// The model gallery: a turntable for looking at props one at a time.
//
// This is a developer view, reached from the pause menu, and it exists because
// judging a hand-written model from inside the game is hopeless — the flat is
// dark, the street is foggy, and half of every prop faces a wall. Here each one
// stands on a lit turntable next to a 1.8 m figure, and the checker mode shows
// whether its UV islands are evenly scaled before anybody paints them.
//
// Its labels are plain ASCII prop ids, which is also what the exported files are
// called. That sidesteps the no-hard-coded-strings rule rather than breaking it:
// nothing here is player-facing, and an id is not a translatable string.

import * as THREE from 'three';
import { PROPS, SETS } from './props/index.js';
import { buildProp } from './props/build.js';
import { SCENES } from './props/scenes.js';

const MODES = ['material', 'wireframe', 'checker', 'normals', 'backfaces'];

/**
 * A UV checker that tiles in TEXEL space, not UV space.
 *
 * The obvious version — one 16x16 checker stretched over 0..1 — lies on any
 * sheet that is not square: on a 64x256 atlas its cells come out 4 texels wide
 * and 16 tall, and every face looks stretched whether it is or not. This is a
 * small tile repeated `atlas size / TILE` times instead, so one check is always
 * CELL texels square. Checks that come out square and equal-sized across the
 * whole prop mean the island scales agree; a face whose checks are bigger is a
 * face getting more texture than its neighbours.
 */
const TILE = 64;          // texture is TILE x TILE
const CELL = 8;           // ...divided into CELL-texel checks

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  const g = c.getContext('2d');
  // Four colours in a 2x2 super-pattern rather than two, so a mirrored or
  // quarter-turned island reads as a colour discontinuity at the seam and not
  // just as checks that happen to line up.
  const hues = [['#c8785a', '#2e2a28'], ['#5a86c8', '#2e2a28']];
  const n = TILE / CELL;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const pair = hues[(Math.floor(y / 2) + Math.floor(x / 2)) % 2];
      g.fillStyle = pair[(x + y) % 2];
      g.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export class ModelGallery {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.02, 200);
    this.index = 0;
    this.sceneIndex = -1;            // -1 = single prop, else SCENES[i]
    this.mode = 0;
    this.showGrid = true;
    this.spin = true;
    this.yaw = 0.7;
    this.pitch = 0.5;
    this.distance = 1.6;
    this.target = new THREE.Vector3(0, 0.4, 0);
    this.current = null;
    this.onChange = null;            // set by the UI so it can redraw the readout

    this.#buildStudio();
    this.checker = checkerTexture();
    this.wireMat = new THREE.MeshBasicMaterial({ color: 0x9fdcc0, wireframe: true, fog: false });
    this.checkMat = new THREE.MeshBasicMaterial({ map: this.checker, fog: false });
    this.normalMat = new THREE.MeshNormalMaterial({ flatShading: true });
    // Red backfaces drawn as a DEPTH-TESTED overlay on top of the shaded prop,
    // not as a replacement material. Swapping the material outright paints
    // every closed solid red — you are always looking at the inside of
    // something's far wall — which flags nothing at all. Depth-tested, the red
    // only wins where a backface is the nearest surface at that pixel, and that
    // is exactly a hole, a skipped face or an inverted normal. Five of those
    // shipped in one batch and were caught by eye; this is the instrument.
    this.backMat = new THREE.MeshBasicMaterial({
      color: 0xff2a18,
      side: THREE.BackSide,
      depthTest: true,
      depthWrite: false,
      fog: false,
    });
  }

  #buildStudio() {
    this.scene.background = new THREE.Color(0x1b1e22);

    // Neutral three-point-ish light. Nothing here is period-correct on purpose:
    // the point is to see the model, not to see the mood.
    this.scene.add(new THREE.HemisphereLight(0xdfe6f0, 0x2a2a2e, 1.6));
    const key = new THREE.DirectionalLight(0xfff3e0, 2.2);
    key.position.set(3, 5, 4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xaebfd6, 0.9);
    fill.position.set(-4, 2, -3);
    this.scene.add(fill);

    this.helpers = new THREE.Group();
    const grid = new THREE.GridHelper(8, 16, 0x4b5560, 0x2c333a);
    grid.position.y = 0.001;
    this.helpers.add(grid);

    // A 1.8 m stick where a person would stand. Every "is this the right size?"
    // question about a prop is really a question about this.
    const figure = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 1.8, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x2f3a44, wireframe: true, fog: false }),
    );
    figure.position.set(-1.15, 0.9, 0);
    this.helpers.add(figure);
    this.scene.add(this.helpers);

    this.holder = new THREE.Group();
    this.scene.add(this.holder);
    this.overlay = new THREE.Group();
    this.scene.add(this.overlay);
  }

  get entries() {
    return PROPS;
  }

  get label() {
    if (this.sceneIndex >= 0) return SCENES[this.sceneIndex].id;
    return this.entries[this.index]?.id ?? '-';
  }

  /** What the readout prints. Kept as data so the DOM layer stays dumb. */
  get info() {
    if (this.sceneIndex >= 0) {
      const s = SCENES[this.sceneIndex];
      return {
        name: s.id, kind: 'scene', set: '-',
        tris: this.#countTriangles(), atlas: '-', islands: '-', used: '-',
        position: `${this.sceneIndex + 1}/${SCENES.length}`,
      };
    }
    const def = this.entries[this.index];
    const a = this.current?.userData.atlas;
    return {
      name: def?.id ?? '-',
      kind: 'prop',
      set: def?.set ?? '-',
      tris: this.current?.userData.triangles ?? 0,
      atlas: a ? `${a.width}x${a.height}` : '-',
      islands: a ? a.islands.length : '-',
      used: a ? `${Math.round(a.used * 100)}%` : '-',
      position: `${this.index + 1}/${this.entries.length}`,
    };
  }

  #countTriangles() {
    let n = 0;
    this.holder.traverse((o) => {
      const idx = o.geometry?.index;
      if (idx) n += idx.count / 3;
      else if (o.geometry?.attributes?.position) n += o.geometry.attributes.position.count / 3;
    });
    return n;
  }

  show(index) {
    this.index = (index + this.entries.length) % this.entries.length;
    this.sceneIndex = -1;
    this.#load(buildProp(this.entries[this.index]));
  }

  showScene(index) {
    this.sceneIndex = (index + SCENES.length) % SCENES.length;
    this.#load(SCENES[this.sceneIndex].build());
  }

  #load(object) {
    this.holder.clear();
    this.holder.add(object);
    this.current = object;

    // Frame whatever arrived: the gallery holds everything from a 0.2 m note to
    // a 40 m observatory, so the camera has to be told the subject's size
    // rather than assume a prop-sized one.
    const bounds = new THREE.Box3().setFromObject(object);
    const size = bounds.getSize(new THREE.Vector3());
    const centre = bounds.getCenter(new THREE.Vector3());
    const reach = Math.max(size.x, size.y, size.z);
    this.target.copy(centre);
    this.distance = Math.max(0.45, reach * 2.0);
    this.helpers.visible = this.showGrid && reach < 12;
    const a = object.userData?.atlas;
    if (a) this.checker.repeat.set(a.width / TILE, a.height / TILE);
    else this.checker.repeat.set(4, 4);
    this.#applyMode();
    this.onChange?.();
  }

  #applyMode() {
    const mode = MODES[this.mode];
    this.overlay.clear();
    this.holder.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.baseMaterial === undefined) o.userData.baseMaterial = o.material;
      if (mode === 'wireframe') o.material = this.wireMat;
      else if (mode === 'checker') o.material = this.checkMat;
      else if (mode === 'normals') o.material = this.normalMat;
      else o.material = o.userData.baseMaterial;
    });
    if (mode !== 'backfaces') return;

    // One red twin per mesh, sharing its geometry and its world transform.
    this.holder.updateWorldMatrix(true, true);
    this.holder.traverse((o) => {
      if (!o.isMesh) return;
      const twin = new THREE.Mesh(o.geometry, this.backMat);
      twin.matrixAutoUpdate = false;
      twin.matrix.copy(o.matrixWorld);
      twin.renderOrder = 1;
      this.overlay.add(twin);
    });
  }

  cycleMode(delta = 1) {
    this.mode = (this.mode + delta + MODES.length) % MODES.length;
    this.#applyMode();
    this.onChange?.();
    return MODES[this.mode];
  }

  toggleGrid() {
    this.showGrid = !this.showGrid;
    this.helpers.visible = this.showGrid;
    this.onChange?.();
  }

  next(delta) {
    if (this.sceneIndex >= 0) this.showScene(this.sceneIndex + delta);
    else this.show(this.index + delta);
  }

  /** Jumps to the first prop of the next set, so 38 props stay navigable. */
  nextSet(delta) {
    if (this.sceneIndex >= 0) { this.show(0); return; }
    const here = this.entries[this.index].set;
    const order = SETS.filter((s) => this.entries.some((p) => p.set === s));
    const at = order.indexOf(here);
    const want = order[(at + delta + order.length) % order.length];
    this.show(this.entries.findIndex((p) => p.set === want));
  }

  orbit(dx, dy) {
    // Same convention as three's OrbitControls and as the texture lab: drag
    // down and the top of the model tips toward you, which means the camera
    // rises. This had the vertical sign the other way round and read inverted.
    this.yaw -= dx * 0.008;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.008, -1.45, 1.45);
    this.spin = false;
  }

  zoom(delta) {
    this.distance = THREE.MathUtils.clamp(this.distance * (1 + delta * 0.0012), 0.15, 120);
  }

  update(dt) {
    if (this.spin) this.yaw += dt * 0.35;
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.distance,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * cp * this.distance,
    );
    this.camera.lookAt(this.target);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}

export { MODES };
