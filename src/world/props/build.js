// Turns a prop definition into something the scene can hold.
//
// A prop is one Mesh sharing one atlas, plus a handful of "extras" that must
// stay off the atlas: screens, bulbs and glass are drawn unlit or emissive and
// have no business being painted alongside the plastic that surrounds them.
//
// Until a texture is painted for a prop the atlas material is a flat colour, so
// the world still reads as greybox and nothing has to be stubbed out. `HAS_MAP`
// is a static list rather than a probe, so the game never requests a texture
// that does not exist.

import * as THREE from 'three';
import { pack } from '../uvpack.js';
import { loadTexture } from '../../render/retro.js';
import { HAS_MAP } from './textures.js';

const materials = new Map();

function atlasMaterial(id, tint) {
  const key = `${id}|${tint}`;
  let m = materials.get(key);
  if (!m) {
    const map = HAS_MAP.includes(id) ? loadTexture(`/assets/props/${id}.webp`) : null;
    m = new THREE.MeshLambertMaterial({
      // A painted atlas carries its own colour, so the tint has to go white or
      // it multiplies into the texture and every prop comes out muddy.
      color: map ? 0xffffff : tint,
      map,
      flatShading: true,
    });
    materials.set(key, m);
  }
  return m;
}

/**
 * @param {object} def   a prop definition from ./index.js
 * @returns {THREE.Group} with `userData.prop` (the def), `userData.atlas`
 *   (what the packer decided) and `userData.parts` (named extras, so a caller
 *   can reach the TV screen's material without walking the tree)
 */
export function buildProp(def) {
  const { mesh, extras = [] } = def.build();
  const atlas = pack(mesh, { density: def.density, max: def.maxAtlas ?? 256 });

  const group = new THREE.Group();
  group.name = def.id;
  const body = new THREE.Mesh(mesh.toGeometry(), atlasMaterial(def.id, def.tint ?? 0x9a9182));
  body.name = `${def.id}.body`;
  group.add(body);

  const parts = {};
  for (const extra of extras) {
    const geo = extra.mesh ? extra.mesh.toGeometry() : extra.geometry;
    const m = new THREE.Mesh(geo, extra.material);
    m.name = `${def.id}.${extra.name}`;
    group.add(m);
    parts[extra.name] = m;
  }

  group.userData.prop = def;
  group.userData.atlas = atlas;
  group.userData.parts = parts;
  group.userData.triangles = mesh.triangleCount
    + extras.reduce((n, e) => n + (e.mesh?.triangleCount ?? 0), 0);
  group.userData.mesh = mesh;
  return group;
}

/** Builds a prop and parks it at a position, the way kit.js places a box. */
export function placeProp(world, def, { pos = [0, 0, 0], rot = 0, scale = 1, solid = null, name = '' } = {}) {
  const group = buildProp(def);
  group.position.set(pos[0], pos[1], pos[2]);
  group.rotation.y = rot;
  group.scale.setScalar(scale);
  if (name) group.name = name;
  world.add(group);
  // Collision stays an explicit box rather than the prop's own bounds: the
  // street's walkable routes depend on it, and letting an
  // antenna or an awning grow the collider is how a door stops being reachable.
  if (solid) world.blocker(solid.size, solid.pos ?? pos);
  return group;
}

/**
 * Concatenates indexed geometries that share an attribute layout.
 *
 * Every geometry `Mesh.toGeometry()` emits is indexed and carries exactly
 * position, normal and uv, so this is a copy rather than the general case
 * three's BufferGeometryUtils has to handle.
 */
function concat(list) {
  let verts = 0, indices = 0;
  for (const g of list) { verts += g.attributes.position.count; indices += g.index.count; }
  const pos = new Float32Array(verts * 3);
  const nor = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  const idx = verts > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);

  let v = 0, i = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, v * 3);
    nor.set(g.attributes.normal.array, v * 3);
    uv.set(g.attributes.uv.array, v * 2);
    const src = g.index.array;
    for (let k = 0; k < src.length; k++) idx[i + k] = src[k] + v;
    v += g.attributes.position.count;
    i += src.length;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * A whole run of one prop as a single mesh per material.
 *
 * The town is assembled out of repeated modules — ninety wall panels, a hundred
 * and some windows, sixty kerb sections, thirty firs — and `placeProp` per copy
 * would hand the renderer a draw call each. They all share one atlas and one
 * material, so the copies are baked into one geometry instead: the street costs
 * about a dozen draw calls rather than four hundred, which is what makes it
 * affordable to dress at all.
 *
 * A placement is `{ pos, rot, scale, solid }`, and `solid` means the same thing
 * it means in `placeProp` — an explicit collision box, never the prop's bounds.
 *
 * @returns {THREE.Group} with `userData.parts` keyed by extra name, so a caller
 *   can put every street lamp's lens out at once.
 */
export function placeProps(world, def, placements, { name = '' } = {}) {
  const group = new THREE.Group();
  group.name = name || `${def.id}.run`;
  if (placements.length) {
    const { mesh, extras = [] } = def.build();
    pack(mesh, { density: def.density, max: def.maxAtlas ?? 256 });
    const parts = [
      { name: 'body', geo: mesh.toGeometry(), material: atlasMaterial(def.id, def.tint ?? 0x9a9182) },
      ...extras.map((e) => ({
        name: e.name,
        geo: e.mesh ? e.mesh.toGeometry() : e.geometry,
        material: e.material,
      })),
    ];

    const matrices = placements.map((p) => new THREE.Matrix4().compose(
      new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot ?? 0, 0)),
      new THREE.Vector3().setScalar(p.scale ?? 1),
    ));

    const named = {};
    for (const part of parts) {
      const copies = matrices.map((m) => part.geo.clone().applyMatrix4(m));
      part.geo.dispose();
      const built = new THREE.Mesh(concat(copies), part.material);
      built.name = `${def.id}.${part.name}`;
      group.add(built);
      named[part.name] = built;
    }
    group.userData.parts = named;
    group.userData.prop = def;
    group.userData.triangles = (mesh.idx.length / 3) * placements.length;
  }

  world.add(group);
  for (const p of placements) if (p.solid) world.blocker(p.solid.size, p.solid.pos ?? p.pos);
  return group;
}
