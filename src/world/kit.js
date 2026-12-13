// Greybox construction kit. Levels are authored in code as boxes; when the
// modular art lands, these calls get textures instead of colours and the
// layout does not have to move.

import * as THREE from 'three';
import { config } from '../core/config.js';
import { loadTexture } from '../render/retro.js';

const materialCache = new Map();

/** Flat-shaded Lambert, the closest thing to a period-correct lit surface. */
export function mat(color, { flat = true, side = THREE.FrontSide, emissive = 0x000000, map = null, transparent = false, opacity = 1 } = {}) {
  const key = `${color}|${flat}|${side}|${emissive}|${map?.uuid ?? ''}|${transparent}|${opacity}`;
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: flat, side, emissive, map, transparent, opacity });
    materialCache.set(key, m);
  }
  return m;
}

export function unlit(color, opts = {}) {
  const key = `unlit|${color}|${opts.map?.uuid ?? ''}|${opts.opacity ?? 1}|${opts.side ?? ''}`;
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color,
      map: opts.map ?? null,
      side: opts.side ?? THREE.FrontSide,
      transparent: (opts.opacity ?? 1) < 1 || opts.transparent === true,
      opacity: opts.opacity ?? 1,
      fog: opts.fog !== false,
    });
    materialCache.set(key, m);
  }
  return m;
}

/**
 * A tiling surface for a greybox box, measured in metres.
 *
 * BoxGeometry lays 0..1 across every face however the box is scaled, so one
 * texture on a 7 m wall and on a 0.5 m sill arrives at two entirely different
 * scales. Every surface therefore carries its own repeat, worked out from the
 * two dimensions of the face that is actually seen: `[width, height]` for a
 * wall, `[width, depth]` for a floor.
 *
 * `tile` is how many metres one repeat of the image covers. The props ship at
 * about 128 texels a metre and the point of that number is that everything in
 * a room looks equally coarse, so a 256-pixel surface wants a 2 m tile to sit
 * beside them rather than out-resolving the furniture standing on it.
 *
 * The texture is loaded once per URL and cloned per repeat. Clones share
 * three's `Source`, so a wall, a ceiling and four reveals cost one upload.
 */
const sheets = new Map();

export function tiled(url, [uMetres, vMetres], tile, { color = 0xffffff, flat = true } = {}) {
  let base = sheets.get(url);
  if (!base) { base = loadTexture(url); sheets.set(url, base); }

  const u = uMetres / tile, v = vMetres / tile;
  const key = `tiled|${url}|${u.toFixed(3)}|${v.toFixed(3)}|${color}|${flat}`;
  let m = materialCache.get(key);
  if (!m) {
    const map = base.clone();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(u, v);
    map.needsUpdate = true;
    m = new THREE.MeshLambertMaterial({ color, map, flatShading: flat });
    materialCache.set(key, m);
  }
  return m;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);

export class World {
  /**
   * @param {object} opts
   * @param {number} opts.floorY   ground level the player walks on
   */
  constructor({ name, floorY = 0, bounds = null, pace = null } = {}) {
    this.name = name;
    this.scene = new THREE.Scene();
    this.colliders = [];
    this.interactables = [];
    this.floorY = floorY;
    this.bounds = bounds;
    this.pace = pace ?? { walk: config.walkSpeed, run: config.runSpeed };
    this.spawn = { position: new THREE.Vector3(0, floorY, 0), yaw: 0 };
    this.tick = null;                  // optional per-frame hook
    this.sounds = [];                  // ambient beds, see sound()
    this._targets = [];                // reused by collectInteractTargets()
  }

  add(obj) {
    this.scene.add(obj);
    return obj;
  }

  /**
   * A solid box. `pos` is the centre in X/Z and the *bottom* in Y, because
   * level layout is almost always "put this thing on the floor".
   */
  box(size, pos, material, { solid = true, name = '', rot = 0 } = {}) {
    const [w, h, d] = size;
    const mesh = new THREE.Mesh(boxGeo, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(pos[0], pos[1] + h / 2, pos[2]);
    // `rot` turns the box about Y *with its UVs*, which is the only way to aim
    // a directional tile. BoxGeometry lays the top face's U along local X and V
    // along local Z, so the road's painted centre line runs down local Z; a
    // street running east-west has to be authored along Z and turned, or the
    // line comes out across the carriageway. `size` stays local, so a turned
    // box of [11, 0.2, 39] is 39 m of street.
    mesh.rotation.y = rot;
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);
    if (solid) this.collide(mesh);
    return mesh;
  }

  /** Registers a mesh's world AABB as a collider. */
  collide(mesh) {
    mesh.updateWorldMatrix(true, false);
    const b = new THREE.Box3().setFromObject(mesh);
    this.colliders.push(b);
    return b;
  }

  /** An invisible wall, for keeping the player inside the playable area. */
  blocker(size, pos) {
    const [w, h, d] = size;
    const b = new THREE.Box3(
      new THREE.Vector3(pos[0] - w / 2, pos[1], pos[2] - d / 2),
      new THREE.Vector3(pos[0] + w / 2, pos[1] + h, pos[2] + d / 2),
    );
    this.colliders.push(b);
    return b;
  }

  /**
   * An interaction point. `label` and `use` are functions so they can react to
   * game state without the level being rebuilt.
   *
   * @param {object} spec
   * @param {THREE.Object3D} spec.target  mesh the reticle must hit
   * @param {() => string} spec.label     prompt text
   * @param {() => void} spec.use         what interacting does
   * @param {() => boolean} [spec.enabled]
   */
  interact({ id, target, label, use, enabled = () => true, range }) {
    const entry = { id, target, label, use, enabled, range };
    this.interactables.push(entry);
    target.userData.interactable = entry;
    target.traverse?.((child) => { child.userData.interactable = entry; });
    return entry;
  }

  /**
   * An ambient bed this world runs for as long as it is on screen.
   *
   * Declared beside the geometry rather than in `game.js`, for the same reason
   * `interact()` is: what a room sounds like is a property of the room. The
   * game starts and stops the whole list on a world transition, so a bed never
   * has to be torn down by hand.
   *
   * Two shapes, and a bed is one or the other:
   *
   *   `pos` makes it **positional** — heard through a PannerNode from a point
   *   in the world. `refDistance` is how far it stays at full level and
   *   `rolloff` how fast it falls off after that; a compressor filling a room
   *   is a large ref and a small rolloff, and a PC fan you only hear leaning
   *   over the desk is the opposite.
   *
   *   `zones` makes it **zoned** — a list of `{ x: [a, b], z: [a, b], gain }`
   *   boxes, with `floor` for standing outside all of them. The loudest
   *   matching box wins. This is for a sound whose level is a fact about the
   *   map rather than a distance to any one object.
   *
   * @param {object} spec  { id, pos?, refDistance?, maxDistance?, rolloff?,
   *                         gain?, zones?, floor? }
   */
  sound(spec) {
    this.sounds.push(spec);
    return spec;
  }

  /**
   * Every mesh the interaction raycast should consider, written into a reused
   * array. The raycast runs every frame, so this must not allocate.
   */
  collectInteractTargets() {
    const out = this._targets;
    out.length = 0;
    for (const entry of this.interactables) {
      if (entry.enabled()) out.push(entry.target);
    }
    return out;
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.geometry && o.geometry !== boxGeo) o.geometry.dispose();
    });
  }
}

/** A thin quad used for posters, screens, signs and card faces. */
export function plane(w, h, material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  return mesh;
}

/** Invisible proxy volume used purely as an interaction target. */
export function trigger(size, pos) {
  const mesh = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ visible: false }));
  mesh.scale.set(size[0], size[1], size[2]);
  mesh.position.set(pos[0], pos[1] + size[1] / 2, pos[2]);
  return mesh;
}
