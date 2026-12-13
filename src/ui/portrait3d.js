// A keeper's portrait as a rigged model rather than a painted sheet.
//
// It is drawn by a renderer of its own into a canvas inside `.vn-portrait`, in
// a scene of its own with its own two lights. Nothing of the world reaches it —
// not the town's fog, not the chapel's lamps, not the retro pass's dither —
// so she looks the same on the seafront at 04:51 as she does in the chapel,
// which is what a painted portrait did for free. The element around the canvas
// is the same one the painted sheets use, so the rise from below and the
// listening dim are still the stylesheet's and apply to her unchanged.
//
// The model carries two looping clips, `idle` and `talk`. The VN says which one is wanted; the mixer blends
// between them, so neither clip has to start from the other's pose.
//
// The canvas is rendered at the world's own resolution (`config.internalHeight`
// over the window height) and blown up with NEAREST, so her pixels are the same
// size as the street's behind her.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { config } from '../core/config.js';

// Framing, in the model's own metres. The painted sheets stand on the bottom
// of the screen and their hands are behind the dialogue box, which costs a
// still picture nothing; for a model whose hands are the animation it costs
// everything. So the view runs well below the cut at y = -0.32, which puts
// the folded hands (y ≈ -0.18) just over the box's top edge at 70vh and the
// cut itself behind the box.
const FOV = 18;
const VIEW_HEIGHT = 0.85;       // of the model plane, bottom edge to top edge
const BOTTOM = -0.49;
// The canvas is larger than its element — wider so an open-armed gesture is not
// cut off at the side, taller so the raised bust keeps its head. The element
// only positions it; it does not clip. `.vn-portrait-3d` carries the same two
// numbers as percentages.
const OVERSCAN_X = 1.5;
const OVERSCAN_Y = 1.2;

// Three-quarter view: she stands in the middle of the screen (`.vn-portrait.model`)
// turned a little to screen right rather than square to the glass. Radians
// about the vertical; positive turns her face to screen right.
const TURN = THREE.MathUtils.degToRad(35);

const BLEND_RATE = 5;           // 1/s — about a third of a second to change clip

const loader = new GLTFLoader();
const models = new Map();       // url -> Promise<gltf | null>

/** Fetches and parses a portrait model. Never rejects: null is "no model". */
export function preloadModel(url) {
  let job = models.get(url);
  if (!job) {
    job = loader.loadAsync(url).catch((err) => {
      console.warn(`portrait model ${url} did not load:`, err);
      return null;
    });
    models.set(url, job);
  }
  return job;
}

let view = null;                // the renderer, built on first use

function buildView() {
  const canvas = document.createElement('canvas');
  canvas.className = 'vn-portrait-3d';
  const renderer = new THREE.WebGLRenderer({
    canvas, alpha: true, antialias: false, premultipliedAlpha: true, stencil: false,
  });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  // Warm, from the upper left, as the painted sheets are lit; a cool fill from
  // below so the robe's folds do not go to black.
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a3046, 1.9));
  const key = new THREE.DirectionalLight(0xffe6c4, 2.2);
  // Between the camera and the way she is turned, so the light lands on the
  // mask rather than on the side of the hood.
  key.position.set(0.9, 1.6, 2.4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb4d8, 0.8);
  rim.position.set(1.5, 0.6, -1.5);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20);
  const dist = VIEW_HEIGHT / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  camera.position.set(0, BOTTOM + VIEW_HEIGHT / 2, dist);
  camera.lookAt(0, BOTTOM + VIEW_HEIGHT / 2, 0);

  return { canvas, renderer, scene, camera, clock: new THREE.Clock() };
}

/** The model on screen, its mixer and clips. */
let actor = null;
let host = null;
let raf = 0;
let talking = false;
let talkWeight = 0;

function makeActor(url, gltf) {
  // Cloning through SkeletonUtils is not needed: there is only ever one of
  // her on screen, so the parsed scene is used as it is.
  const root = gltf.scene;
  root.rotation.y = TURN;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.material;
    const map = src.map;
    if (map) {
      map.magFilter = THREE.NearestFilter;
      map.minFilter = THREE.NearestFilter;
      map.generateMipmaps = false;
      map.needsUpdate = true;
    }
    // Lambert rather than the exporter's PBR: the texture carries its own
    // painted shading, and a matte response under two lights is what the
    // rest of the game's surfaces look like.
    o.material = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
    src.dispose();
    o.frustumCulled = false;      // the skinned bounds are the T-pose's
  });
  const mixer = new THREE.AnimationMixer(root);
  const clip = (name) => THREE.AnimationClip.findByName(gltf.animations, name);
  const idle = mixer.clipAction(clip('idle'));
  const talk = mixer.clipAction(clip('talk'));
  idle.play();
  talk.play();
  talk.setEffectiveWeight(0);
  return { url, root, mixer, idle, talk };
}

function resize() {
  const rect = host.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  // One canvas pixel per world pixel: the world renders `internalHeight` rows
  // over the whole window.
  const scale = config.internalHeight / window.innerHeight;
  const w = Math.max(1, Math.round(rect.width * OVERSCAN_X * scale));
  const h = Math.max(1, Math.round(rect.height * OVERSCAN_Y * scale));
  const { renderer, camera } = view;
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  return true;
}

function frame() {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(view.clock.getDelta(), 0.1);
  // Nothing to draw while the panel is hidden; the clock still runs, so she
  // does not snap when it comes back.
  if (!actor || !host || host.offsetParent === null) return;
  if (!resize()) return;

  const target = talking ? 1 : 0;
  talkWeight += (target - talkWeight) * Math.min(1, dt * BLEND_RATE);
  actor.talk.setEffectiveWeight(talkWeight);
  actor.idle.setEffectiveWeight(1 - talkWeight);
  actor.mixer.update(dt);
  view.renderer.render(view.scene, view.camera);
}

export const portrait3d = {
  /** True while a model is mounted. */
  get active() { return !!actor; },

  /**
   * Puts the model at `url` into `el`. Resolves true once she is on screen,
   * false if the model could not be had — the caller falls back to the sheet.
   */
  async mount(el, url) {
    if (actor?.url === url && host === el) return true;
    const gltf = await preloadModel(url);
    if (!gltf) return false;
    try {
      view ??= buildView();
    } catch (err) {
      console.warn('no WebGL for the portrait model:', err);
      return false;
    }
    if (actor && actor.url !== url) view.scene.remove(actor.root);
    if (!actor || actor.url !== url) {
      actor = models.get(`${url}#actor`) ?? makeActor(url, gltf);
      models.set(`${url}#actor`, actor);
      view.scene.add(actor.root);
    }
    host = el;
    if (view.canvas.parentElement !== el) el.appendChild(view.canvas);
    // `talking` is left as it is: the VN asks for the talk clip on the same
    // tick it asks for the model, and the load resolves after that — resetting
    // it here is what kept her hands folded through her whole first scene.
    talkWeight = talking ? 1 : 0;
    view.clock.getDelta();
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  },

  unmount() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (actor) view.scene.remove(actor.root);
    actor = null;
    host = null;
    view?.canvas.remove();
  },

  /** `talk` while she is speaking, `idle` otherwise. */
  setTalking(on) {
    talking = !!on;
  },

  /** For debugging: which clip is winning, by how much, and where the talk loop is. */
  get talkWeight() { return talkWeight; },
  get talkTime() { return actor?.talk.time ?? null; },
};

// Exposed in dev builds so the getters above can be read from the console.
if (import.meta.env?.DEV) window.__portrait3d = portrait3d;
