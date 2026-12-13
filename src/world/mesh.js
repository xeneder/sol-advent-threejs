// Hand-authored geometry with named UV islands.
//
// Every prop in the game is written as code here rather than imported from a
// modelling package, and the whole point of this file is that the UVs come out
// paintable: each face lands in its own island, upright, at one fixed number of
// texels per metre, so a texture drawn over the exported layout lines up.
//
// A Mesh accumulates triangles in *world-ish local* space and records, per
// island, where each vertex sits inside that island **in metres**. Nothing is
// normalised to 0..1 until `pack()` in uvpack.js has decided how big the atlas
// is and where each island goes. That order matters: island size in texels is
// derived from island size in metres, so the density is uniform across a prop
// and across the whole game.

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * The 2D frame a planar face is projected through.
 *
 * Deliberately built from world axes rather than from the face's first edge:
 * an edge-derived frame rotates islands arbitrarily, and a human painting a
 * 64-pixel texture needs "up on the model is up on the canvas" to hold. So a
 * roughly-vertical face gets world up as its V, and a roughly-horizontal one is
 * laid out like a plan view.
 */
function frameFor(n) {
  if (Math.abs(n.y) > 0.7) {
    return {
      t: new THREE.Vector3(1, 0, 0),
      b: new THREE.Vector3(0, 0, n.y > 0 ? -1 : 1),
    };
  }
  const t = new THREE.Vector3().crossVectors(UP, n).normalize();
  const b = new THREE.Vector3().crossVectors(n, t).normalize();
  return { t, b };
}

/**
 * How small a cross product counts as "these three points are in a line".
 *
 * It is the squared length of the cross product, which is four times the
 * triangle's area squared, and it is set with a lot of room under the real
 * geometry rather than just under it. The smallest surviving triangle in the
 * whole set is 4.0e-5 m2 — a 0.4 cm2 sliver on `beige_pc` — which comes out at
 * 6.4e-9 here. At 1e-9 that sliver clears the bar by 6.4x, which is not a
 * margin, it is a coincidence waiting to be spent by the next small prop. 1e-12
 * leaves it 6400x, and a genuinely collapsed corner is exactly 0 whatever the
 * scale, so nothing is lost at the other end.
 */
const FLAT = 1e-12;

/** The polygon's normal, from the first corner that is not in line with the first two. */
function derivedNormal(points) {
  const a = points[0];
  const ab = new THREE.Vector3().subVectors(points[1], a);
  for (let i = 2; i < points.length; i++) {
    const n = new THREE.Vector3().crossVectors(ab, new THREE.Vector3().subVectors(points[i], a));
    if (n.lengthSq() > FLAT) return n.normalize();
  }
  // Every corner in one line. Nothing sensible to return, and nothing to draw
  // either — `degenerate` drops every triangle this face could make.
  return new THREE.Vector3();
}

function degenerate(a, b, c) {
  return new THREE.Vector3().crossVectors(
    new THREE.Vector3().subVectors(b, a),
    new THREE.Vector3().subVectors(c, a),
  ).lengthSq() <= FLAT;
}

export class Mesh {
  constructor(name) {
    this.name = name;
    this.pos = [];          // flat xyz
    this.nor = [];          // flat xyz
    this.uvm = [];          // flat uv, still in METRES inside the island
    this.island = [];       // per-vertex island id
    this.idx = [];
    /** @type {Map<string, {id: string, minU: number, minV: number, maxU: number, maxV: number}>} */
    this.islands = new Map();
    this.$v = new THREE.Vector3();
  }

  get triangleCount() {
    return this.idx.length / 3;
  }

  #vertex(p, n, u, v, island) {
    const i = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uvm.push(u, v);
    this.island.push(island);
    let box = this.islands.get(island);
    if (!box) {
      box = { id: island, minU: u, minV: v, maxU: u, maxV: v };
      this.islands.set(island, box);
    } else {
      if (u < box.minU) box.minU = u;
      if (v < box.minV) box.minV = v;
      if (u > box.maxU) box.maxU = u;
      if (v > box.maxV) box.maxV = v;
    }
    return i;
  }

  /**
   * A planar convex polygon, wound counter-clockwise seen from its front.
   *
   * @param {THREE.Vector3[]} points  3 or more coplanar corners
   * @param {object} [opts]
   * @param {string} [opts.island]    island to land in; defaults to its own
   * @param {number[][]} [opts.uv]    explicit per-point (u,v) in metres, for
   *   faces that must share an island with their neighbours (an unrolled
   *   cylinder side, a post's four faces laid out as one strip)
   * @param {THREE.Vector3} [opts.normal]  override the derived normal
   */
  face(points, { island = null, uv = null, normal = null } = {}) {
    const a = points[0];
    // The normal comes from the first corner that actually spans a plane with
    // the first two, not from points 0/1/2 outright.
    //
    // A quad is allowed to have a collapsed edge — a wedge is a box with one
    // pair of corners brought together, which is what a roof slope with no
    // fascia IS — and `hull8` hands its faces over in a fixed order, so the
    // repeated corner can land at index 2. `cross()` of two parallel edges is
    // the zero vector, `normalize()` leaves it zero, and the whole face is then
    // written with a normal of (0,0,0): flat Lambert renders it black, and
    // `frameFor` builds the island's UV frame off it, so the island's projected
    // size moves and the atlas repacks. All of that from a quad that looks
    // perfectly reasonable in the source.
    const n = normal ? normal.clone().normalize() : derivedNormal(points);

    const id = island ?? `${this.name}.f${this.islands.size}`;
    let local = uv;
    if (!local) {
      const { t, b: bt } = frameFor(n);
      local = points.map((p) => {
        const d = new THREE.Vector3().subVectors(p, a);
        return [d.dot(t), d.dot(bt)];
      });
    }

    const first = this.#vertex(points[0], n, local[0][0], local[0][1], id);
    let prev = this.#vertex(points[1], n, local[1][0], local[1][1], id);
    for (let i = 2; i < points.length; i++) {
      const cur = this.#vertex(points[i], n, local[i][0], local[i][1], id);
      // The collapsed corner of a wedge fans into one real triangle and one of
      // zero area. The zero one draws nothing, but it is still a triangle in
      // the budget and still a face that has to be given a winding,
      // and it has none. Dropped. The vertex stays: it is already in the
      // island's bounds and removing it would not shrink them.
      if (!degenerate(points[0], points[i - 1], points[i])) {
        this.idx.push(first, prev, cur);
      }
      prev = cur;
    }
    return id;
  }

  /** Appends another mesh's triangles, optionally transformed. */
  merge(other, matrix = null) {
    const base = this.pos.length / 3;
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    for (let i = 0; i < other.pos.length; i += 3) {
      p.set(other.pos[i], other.pos[i + 1], other.pos[i + 2]);
      n.set(other.nor[i], other.nor[i + 1], other.nor[i + 2]);
      if (matrix) { p.applyMatrix4(matrix); n.applyMatrix3(nm).normalize(); }
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
    }
    for (let i = 0; i < other.uvm.length; i++) this.uvm.push(other.uvm[i]);
    for (const id of other.island) this.island.push(id);
    for (const i of other.idx) this.idx.push(base + i);
    for (const [id, box] of other.islands) {
      const mine = this.islands.get(id);
      if (!mine) this.islands.set(id, { ...box });
      else {
        mine.minU = Math.min(mine.minU, box.minU);
        mine.minV = Math.min(mine.minV, box.minV);
        mine.maxU = Math.max(mine.maxU, box.maxU);
        mine.maxV = Math.max(mine.maxV, box.maxV);
      }
    }
    return this;
  }

  /**
   * A BufferGeometry. UVs are whatever `pack()` last wrote; calling this before
   * packing gives metre-scale UVs, which is only useful for a debug view.
   */
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv ?? this.uvm, 2));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
