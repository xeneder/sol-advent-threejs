// The primitive vocabulary every prop is written in.
//
// These are not three's built-in geometries: those UV-map all six faces of a
// box onto the same 0..1 square, which is exactly the layout a painter cannot
// use. Each generator here emits its faces into named islands instead, sized in
// metres, so uvpack.js can lay them out side by side at a fixed texel density.
//
// Convention throughout: `pos` is the centre in X/Z and the **bottom** in Y,
// matching World.box() in kit.js, because placing a prop is almost always
// "stand this on the floor at x,z".

import * as THREE from 'three';
import { Mesh } from './mesh.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

/** The six faces of a box, by the axis they look down. */
export const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

/**
 * Resolves a face name to an island name.
 *
 * `island` may be absent (one island per face), a string (all six in one), or
 * a function, which is how symmetric props pair opposite faces onto a single
 * island. `PAIR_X` below is the common case.
 */
function islander(name, island) {
  if (typeof island === 'function') return (f) => island(f);
  if (island) return () => island;
  return (f) => `${name}.${f}`;
}

/** Puts the two side faces of a symmetric prop on one island. */
export const PAIR_X = (name) => (f) => (f === 'px' || f === 'nx' ? `${name}.side` : `${name}.${f}`);
export const PAIR_Z = (name) => (f) => (f === 'pz' || f === 'nz' ? `${name}.end` : `${name}.${f}`);

/**
 * An axis-aligned box.
 *
 * @param {Mesh} mesh
 * @param {object} spec
 * @param {string} spec.name       island prefix; faces become `<name>.px` etc.
 * @param {number[]} spec.size     [w, h, d]
 * @param {number[]} [spec.pos]    centre X/Z, bottom Y
 * @param {string[]} [spec.faces]  which faces to emit; omit the ones buried
 *   inside the model or pressed against a wall — at 60-200 triangles a prop, a
 *   hidden bottom is a fifth of the budget spent on nothing
 * @param {string|function} [spec.island]  a string puts every face in one
 *   island; a function `(face) => islandName` lets faces share selectively.
 *   Mirror-image faces are the usual case: a television's two sides get painted
 *   the same way, and pairing them saves a third of its sheet.
 */
export function box(mesh, { name, size, pos = [0, 0, 0], faces = FACES, island = null }) {
  const [w, h, d] = size;
  const [cx, by, cz] = pos;
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = by, y1 = by + h;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  const at = islander(name, island);

  if (faces.includes('px')) mesh.face([v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1)], { island: at('px') });
  if (faces.includes('nx')) mesh.face([v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0)], { island: at('nx') });
  if (faces.includes('py')) mesh.face([v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0)], { island: at('py') });
  if (faces.includes('ny')) mesh.face([v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], { island: at('ny') });
  if (faces.includes('pz')) mesh.face([v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)], { island: at('pz') });
  if (faces.includes('nz')) mesh.face([v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0)], { island: at('nz') });
  return mesh;
}

/**
 * A box whose top face is a different size from its bottom — the shape almost
 * every piece of 1990s consumer plastic actually is. CRT bodies, lamp shades,
 * waste bins and awnings are all this.
 *
 * `shift` moves the top face sideways, which is how a CRT's sloped front and a
 * monitor's tilted face get made without a second primitive.
 */
export function taper(mesh, { name, bottom, top, h, pos = [0, 0, 0], shift = [0, 0], faces = FACES }) {
  const [bw, bd] = bottom;
  const [tw, td] = top;
  const [cx, by, cz] = pos;
  const [sx, sz] = shift;
  const b = { x0: cx - bw / 2, x1: cx + bw / 2, z0: cz - bd / 2, z1: cz + bd / 2, y: by };
  const t = { x0: cx + sx - tw / 2, x1: cx + sx + tw / 2, z0: cz + sz - td / 2, z1: cz + sz + td / 2, y: by + h };

  if (faces.includes('ny')) mesh.face([v(b.x0, b.y, b.z0), v(b.x1, b.y, b.z0), v(b.x1, b.y, b.z1), v(b.x0, b.y, b.z1)], { island: `${name}.ny` });
  if (faces.includes('py')) mesh.face([v(t.x0, t.y, t.z1), v(t.x1, t.y, t.z1), v(t.x1, t.y, t.z0), v(t.x0, t.y, t.z0)], { island: `${name}.py` });
  if (faces.includes('pz')) mesh.face([v(b.x0, b.y, b.z1), v(b.x1, b.y, b.z1), v(t.x1, t.y, t.z1), v(t.x0, t.y, t.z1)], { island: `${name}.pz` });
  if (faces.includes('nz')) mesh.face([v(b.x1, b.y, b.z0), v(b.x0, b.y, b.z0), v(t.x0, t.y, t.z0), v(t.x1, t.y, t.z0)], { island: `${name}.nz` });
  if (faces.includes('px')) mesh.face([v(b.x1, b.y, b.z1), v(b.x1, b.y, b.z0), v(t.x1, t.y, t.z0), v(t.x1, t.y, t.z1)], { island: `${name}.px` });
  if (faces.includes('nx')) mesh.face([v(b.x0, b.y, b.z0), v(b.x0, b.y, b.z1), v(t.x0, t.y, t.z1), v(t.x0, t.y, t.z0)], { island: `${name}.nx` });
  return mesh;
}

/**
 * A box given as eight explicit corners — the escape hatch for every shape
 * that is a box pulled out of square: a CRT cabinet narrowing toward its back,
 * a shop awning, a kerb with a chamfered lip, a wedge of roof.
 *
 * Corner order is bottom then top, each running counter-clockwise seen from
 * above: 0 (-x,-z), 1 (+x,-z), 2 (+x,+z), 3 (-x,+z), then 4..7 above them.
 * Face windings are derived from that order, so a hull passed in the wrong
 * order renders inside-out rather than silently mis-lighting.
 */
export function hull8(mesh, { name, pts, faces = FACES, island = null }) {
  const at = islander(name, island);
  const [a, b, c, d, e, f, g, h] = pts;
  if (faces.includes('ny')) mesh.face([a, b, c, d], { island: at('ny') });
  if (faces.includes('py')) mesh.face([h, g, f, e], { island: at('py') });
  if (faces.includes('nz')) mesh.face([b, a, e, f], { island: at('nz') });
  if (faces.includes('pz')) mesh.face([d, c, g, h], { island: at('pz') });
  if (faces.includes('px')) mesh.face([c, b, f, g], { island: at('px') });
  if (faces.includes('nx')) mesh.face([a, d, h, e], { island: at('nx') });
  return mesh;
}

/**
 * A rectangular frame — four quads round a hole — plus, optionally, a funnel
 * running back from that hole to a smaller one.
 *
 * This is how every recessed screen in the game is built. Modelling a CRT
 * bezel as four boxes costs 40 triangles and looks the same; this costs 8 for
 * the face and 8 more for the recess.
 */
export function frame(mesh, {
  name, outer, inner, pos = [0, 0, 0], facing = 'pz',
  depth = 0, innerScale = 1, innerOffset = [0, 0], backing = true,
}) {
  const [ow, oh] = outer;
  const [iw, ih] = inner;
  const [cx, cy, cz] = pos;
  const [ox, oy] = innerOffset;
  const sign = facing === 'pz' ? 1 : -1;
  // Local (right, up) -> world, so the same code serves a TV facing +Z and a
  // monitor facing -Z without a second set of corner literals.
  const P = (r, u, back) => v(cx + r, cy + u, cz - sign * back);
  const O = { l: -ow / 2, r: ow / 2, d: -oh / 2, u: oh / 2 };
  const I = { l: ox - iw / 2, r: ox + iw / 2, d: oy - ih / 2, u: oy + ih / 2 };

  // Explicit UVs throughout. Four quads sharing an island cannot each project
  // from their own first corner — they would all land on top of each other and
  // one painted patch would come out on all four sides of the bezel. The ring
  // is laid out as the rectangle it actually is, hole and all: a painter sees
  // the front of the set the way they see it on the model, and the dead texels
  // behind the screen are a price worth paying for that.
  const q = (pp, uu) => mesh.face(
    sign > 0 ? pp : [...pp].reverse(),
    { island: `${name}.face`, uv: sign > 0 ? uu : [...uu].reverse() },
  );
  const F = (r, u) => [r - O.l, u - O.d];

  q([P(O.l, O.d, 0), P(O.r, O.d, 0), P(O.r, I.d, 0), P(O.l, I.d, 0)],
    [F(O.l, O.d), F(O.r, O.d), F(O.r, I.d), F(O.l, I.d)]);
  q([P(O.l, I.u, 0), P(O.r, I.u, 0), P(O.r, O.u, 0), P(O.l, O.u, 0)],
    [F(O.l, I.u), F(O.r, I.u), F(O.r, O.u), F(O.l, O.u)]);
  q([P(O.l, I.d, 0), P(I.l, I.d, 0), P(I.l, I.u, 0), P(O.l, I.u, 0)],
    [F(O.l, I.d), F(I.l, I.d), F(I.l, I.u), F(O.l, I.u)]);
  q([P(I.r, I.d, 0), P(O.r, I.d, 0), P(O.r, I.u, 0), P(I.r, I.u, 0)],
    [F(I.r, I.d), F(O.r, I.d), F(O.r, I.u), F(I.r, I.u)]);

  if (depth > 0) {
    const s = innerScale;
    const S = { l: ox - (iw * s) / 2, r: ox + (iw * s) / 2, d: oy - (ih * s) / 2, u: oy + (ih * s) / 2 };
    // The four sloping walls of the recess, stacked in rows rather than run end
    // to end. Unrolling them into one band gives a 128x4 sliver that on its own
    // forces the whole prop onto a 256-wide sheet; four short rows pack into a
    // stubby block instead. Nothing is lost — at three texels deep there is no
    // continuity across the corners to preserve.
    const slant = Math.hypot(depth, Math.max(iw - iw * s, ih - ih * s) / 2);
    let row = 0;
    const wall = (rim, deep, len) => {
      const y0 = row * slant;
      row += 1;
      const uu = [[0, y0], [len, y0], [len, y0 + slant], [0, y0 + slant]];
      const pp = [P(...rim[0], 0), P(...rim[1], 0), P(...deep[1], depth), P(...deep[0], depth)];
      mesh.face(sign > 0 ? pp : [...pp].reverse(),
        { island: `${name}.recess`, uv: sign > 0 ? uu : [...uu].reverse() });
    };
    wall([[I.l, I.d], [I.r, I.d]], [[S.l, S.d], [S.r, S.d]], iw);
    wall([[I.r, I.d], [I.r, I.u]], [[S.r, S.d], [S.r, S.u]], ih);
    wall([[I.r, I.u], [I.l, I.u]], [[S.r, S.u], [S.l, S.u]], iw);
    wall([[I.l, I.u], [I.l, I.d]], [[S.l, S.u], [S.l, S.d]], ih);

    // The floor of the recess. Without it the hole goes clean through the prop
    // and you see the inside of its far wall — which read as "hollow shell"
    // on every recessed front until it was put in. A screen or a drive plate
    // usually sits a couple of millimetres in front of this and hides it.
    if (backing) {
      const bp = [P(S.l, S.d, depth), P(S.r, S.d, depth), P(S.r, S.u, depth), P(S.l, S.u, depth)];
      const bu = [[0, 0], [iw * s, 0], [iw * s, ih * s], [0, ih * s]];
      mesh.face(sign > 0 ? bp : [...bp].reverse(),
        { island: `${name}.back`, uv: sign > 0 ? bu : [...bu].reverse() });
    }
  }
  return mesh;
}

/**
 * A prism about the Y axis: cylinder, cone or truncated cone.
 *
 * The side wall is emitted as ONE island, unrolled — u runs along the
 * circumference, v up the wall — so a painted band round a lamp post or a bin
 * stays continuous instead of breaking at every facet.
 *
 * @param {number} spec.sides  6 or 8 for props; the period had no more
 */
export function prism(mesh, {
  name, r0, r1 = r0, h, sides = 8, pos = [0, 0, 0],
  caps = ['py', 'ny'], start = 0, invert = false,
}) {
  const [cx, by, cz] = pos;
  const ring = (r, y) => {
    const out = [];
    for (let i = 0; i < sides; i++) {
      const a = start + (i / sides) * Math.PI * 2;
      out.push(v(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
    }
    return out;
  };
  const lo = ring(r0, by);
  const hi = ring(r1, by + h);

  // Unrolled side: u steps by the arc length of each facet, so texel density
  // round the wall matches the density everywhere else on the prop.
  const arc = (2 * Math.PI * Math.max(r0, r1)) / sides;
  const slant = Math.hypot(h, r1 - r0);
  const side = `${name}.side`;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    // Wound lo[i] -> hi[i] -> hi[j] -> lo[j], which puts the normal AWAY from
    // the axis. The obvious order (lo, lo, hi, hi) walks the ring the other way
    // and points every side face inward: every cylinder and cone in the game —
    // both waste bins, the lamp shades, the observatory drum and dome — was
    // showing its own interior, and the flat-shaded lighting was inverted with
    // it. `invert` is for surfaces that genuinely face inward, such as the
    // inside of a lampshade hanging over the card table.
    const ring = invert
      ? [lo[i], lo[j], hi[j], hi[i]]
      : [lo[i], hi[i], hi[j], lo[j]];
    const uv = invert
      ? [[i * arc, 0], [(i + 1) * arc, 0], [(i + 1) * arc, slant], [i * arc, slant]]
      : [[i * arc, 0], [i * arc, slant], [(i + 1) * arc, slant], [(i + 1) * arc, 0]];
    mesh.face(ring, { island: side, uv });
  }
  if (caps.includes('py') && r1 > 1e-5) {
    const top = invert ? [...hi] : [...hi].reverse();
    mesh.face(top, { island: `${name}.py`, normal: v(0, invert ? -1 : 1, 0) });
  }
  if (caps.includes('ny') && r0 > 1e-5) {
    const bot = invert ? [...lo].reverse() : [...lo];
    mesh.face(bot, { island: `${name}.ny`, normal: v(0, invert ? 1 : -1, 0) });
  }
  return mesh;
}

/**
 * A tube through a run of points: every cable, flex and cord in the game.
 *
 * Cables were first built by dropping two straight prisms near each other and
 * rotating them by eye, which left a visible gap at every bend — the modem's
 * lead was two sticks that did not meet. This carries one ring along the whole
 * path instead, so the joints close by construction.
 *
 * The ring frame is parallel-transported rather than rebuilt from a fixed up
 * vector: rebuilding it makes the tube spin about its own axis at every bend,
 * which is invisible on a plain cable and very visible on a striped one.
 */
export function cable(mesh, { name, points, r = 0.006, sides = 4 }) {
  const path = points.map((p) => (Array.isArray(p) ? v(p[0], p[1], p[2]) : p.clone()));
  if (path.length < 2) return mesh;

  const tangents = path.map((_, i) => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    return new THREE.Vector3().subVectors(b, a).normalize();
  });

  // Seed the frame with whichever axis is least parallel to the first tangent.
  const t0 = tangents[0];
  const seed = Math.abs(t0.y) < 0.9 ? v(0, 1, 0) : v(1, 0, 0);
  let U = new THREE.Vector3().crossVectors(t0, seed).normalize();

  const rings = [];
  const lengths = [0];
  for (let i = 0; i < path.length; i++) {
    const T = tangents[i];
    // Slide the previous U into the new normal plane instead of re-deriving it.
    U = U.clone().sub(T.clone().multiplyScalar(U.dot(T))).normalize();
    const V = new THREE.Vector3().crossVectors(U, T).normalize();
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      ring.push(new THREE.Vector3()
        .copy(path[i])
        .addScaledVector(U, Math.cos(a) * r)
        .addScaledVector(V, Math.sin(a) * r));
    }
    rings.push(ring);
    if (i > 0) lengths.push(lengths[i - 1] + path[i].distanceTo(path[i - 1]));
  }

  const arc = (2 * Math.PI * r) / sides;
  const island = `${name}.side`;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      // Same winding as prism(): along the path first, then round the ring.
      mesh.face([rings[i][k], rings[i + 1][k], rings[i + 1][j], rings[i][j]], {
        island,
        uv: [
          [k * arc, lengths[i]], [k * arc, lengths[i + 1]],
          [(k + 1) * arc, lengths[i + 1]], [(k + 1) * arc, lengths[i]],
        ],
      });
    }
  }
  return mesh;
}

/** A single quad, for screens, posters, signs and anything genuinely flat. */
export function plate(mesh, { name, w, h, pos = [0, 0, 0], facing = 'pz' }) {
  const [cx, cy, cz] = pos;
  const hw = w / 2, hh = h / 2;
  const pts = {
    pz: [v(cx - hw, cy - hh, cz), v(cx + hw, cy - hh, cz), v(cx + hw, cy + hh, cz), v(cx - hw, cy + hh, cz)],
    nz: [v(cx + hw, cy - hh, cz), v(cx - hw, cy - hh, cz), v(cx - hw, cy + hh, cz), v(cx + hw, cy + hh, cz)],
    px: [v(cx, cy - hh, cz + hw), v(cx, cy - hh, cz - hw), v(cx, cy + hh, cz - hw), v(cx, cy + hh, cz + hw)],
    nx: [v(cx, cy - hh, cz - hw), v(cx, cy - hh, cz + hw), v(cx, cy + hh, cz + hw), v(cx, cy + hh, cz - hw)],
    py: [v(cx - hw, cy, cz + hh), v(cx + hw, cy, cz + hh), v(cx + hw, cy, cz - hh), v(cx - hw, cy, cz - hh)],
    ny: [v(cx - hw, cy, cz - hh), v(cx + hw, cy, cz - hh), v(cx + hw, cy, cz + hh), v(cx - hw, cy, cz + hh)],
  }[facing];
  mesh.face(pts, { island: name });
  return mesh;
}

/**
 * A run of thin slats — blinds, shutters, vents, a bin's ribs, a grille.
 *
 * Every slat is a translated copy of one box, so each slat's faces project to
 * exactly the same island coordinates as its neighbours' and the whole run
 * costs one slat's worth of atlas. Twelve copies of one stripe would otherwise
 * eat most of a 64-pixel sheet.
 */
export function slats(mesh, { name, count, size, pos, step, axis = 'y', tilt = 0, faces = FACES }) {
  const [w, h, d] = size;
  const [cx, by, cz] = pos;
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const one = new Mesh(`${name}${i}`);
    box(one, { name, size: [w, h, d], pos: [0, -h / 2, 0], faces });
    const p = axis === 'y' ? [cx, by + i * step, cz]
      : axis === 'x' ? [cx + i * step, by, cz]
        : [cx, by, cz + i * step];
    m.makeRotationX(tilt);
    m.setPosition(p[0], p[1], p[2]);
    mesh.merge(one, m);
  }
  return mesh;
}

/** Four legs under a table, chair or bed. Cheap, and always wanted together. */
export function legs(mesh, { name, spanX, spanZ, h, thick, pos = [0, 0, 0], taperTo = null }) {
  const [cx, by, cz] = pos;
  const t = thick;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = cx + (sx * (spanX - t)) / 2;
      const z = cz + (sz * (spanZ - t)) / 2;
      if (taperTo) {
        taper(mesh, {
          name, bottom: [taperTo, taperTo], top: [t, t], h, pos: [x, by, z],
          faces: ['px', 'nx', 'pz', 'nz'],
        });
      } else {
        box(mesh, { name, size: [t, h, t], pos: [x, by, z], faces: ['px', 'nx', 'pz', 'nz'] });
      }
    }
  }
  return mesh;
}

/** Merges a sub-mesh into a parent under a transform. */
export function place(parent, child, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  const m = new THREE.Matrix4();
  m.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(scale, scale, scale),
  );
  parent.merge(child, m);
  return parent;
}

export { Mesh };
