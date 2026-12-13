// The one audio device, and the two buses everything hangs off.
//
// Both `music.js` and `sfx.js` need a context, an unlock and a listener, and
// there must be exactly one of each: two AudioContexts is two output devices,
// two listeners that disagree, and a gesture that unlocks only half the game.
//
// Nothing here ever throws. A browser with no Web Audio is a silent game, not
// a broken one.

import * as THREE from 'three';
import { settings } from '../core/config.js';

/**
 * The two buses, their levels, and the setting each one answers to.
 *
 * Music sits under the dialogue and the effects sit over it, which is why they
 * are two buses and not one: the pause menu turns them off separately, and a
 * player who wants the town's sea without the night's theme can have it.
 */
const BUSES = {
  music: { level: 0.55, setting: 'music' },
  sfx: { level: 0.85, setting: 'sound' },
};

let ctx = null;
const buses = {};

/**
 * The AudioContext, built on demand rather than at module load, so a boot that
 * never reaches a scene never opens an audio device.
 *
 * Browsers hand back a suspended context until a gesture has happened, and
 * `resume()` is only allowed from inside one. Decoding works suspended, so
 * warming never waits for the player to click anything; only the sources do.
 */
export function audioContext() {
  if (ctx) return ctx;
  const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  for (const [name, spec] of Object.entries(BUSES)) {
    const gain = ctx.createGain();
    gain.gain.value = settings[spec.setting] ? spec.level : 0;
    gain.connect(ctx.destination);
    buses[name] = gain;
  }
  if (ctx.state === 'suspended') unlockOnGesture();
  return ctx;
}

/** The gain every source of one kind is connected to. */
export function bus(name) {
  audioContext();
  return buses[name] ?? null;
}

/** Ramps a bus to its level or to nothing, for the pause menu's two rows. */
export function setBusEnabled(name, on) {
  const c = audioContext();
  const gain = buses[name];
  if (!c || !gain) return;
  const now = c.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(on ? BUSES[name].level : 0, now + 0.25);
}

/**
 * Resumes the context on the first click or key the page sees.
 *
 * Capture phase, so it runs ahead of whatever the click was actually for — the
 * title screen's New Game button is the first gesture in every session, and
 * Day 1 opens with sound because of this. It takes itself off only once the
 * resume has actually succeeded, so a gesture the browser declines to count
 * leaves the next one still able to do it.
 */
function unlockOnGesture() {
  const resume = () => {
    ctx?.resume().then(() => {
      removeEventListener('pointerdown', resume, true);
      removeEventListener('keydown', resume, true);
    }).catch(() => {});
  };
  addEventListener('pointerdown', resume, { capture: true });
  addEventListener('keydown', resume, { capture: true });
}

/**
 * Points the listener at the camera. Called every frame a world is on screen.
 *
 * Two APIs: the AudioParam form is current and the setPosition/setOrientation
 * pair is deprecated but is what some builds still ship. Written to the params
 * where they exist, because `setPosition` logs a deprecation warning on every
 * frame in some Chrome builds, which is 60 lines of console a second.
 */
// A real Vector3, not a duck-typed literal: `getWorldDirection` writes through
// `target.set()`, so a plain {x,y,z} throws — and it threw on *every frame*,
// which took the renderer down with it because this used to run before the
// draw. Found by probe, 1745 pageerrors in one short run.
const fwd = new THREE.Vector3();
export function setListener(camera) {
  const c = audioContext();
  if (!c) return;
  const l = c.listener;
  camera.getWorldDirection(fwd);
  if (l.positionX) {
    l.positionX.value = camera.position.x;
    l.positionY.value = camera.position.y;
    l.positionZ.value = camera.position.z;
    l.forwardX.value = fwd.x;
    l.forwardY.value = fwd.y;
    l.forwardZ.value = fwd.z;
    l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
  } else {
    l.setPosition(camera.position.x, camera.position.y, camera.position.z);
    l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
  }
}
