// First-person controller.
//
// Deliberately not physics-driven: axis-aligned box colliders, a circle for the
// player, no gravity beyond a fixed floor height. Enough for a 1997 shooter.

import * as THREE from 'three';
import { config, settings } from '../core/config.js';

const KEY_FORWARD = new Set(['KeyW', 'ArrowUp']);
const KEY_BACK = new Set(['KeyS', 'ArrowDown']);
const KEY_LEFT = new Set(['KeyA', 'ArrowLeft']);
const KEY_RIGHT = new Set(['KeyD', 'ArrowRight']);

const STEP_HEIGHT = 0.35;      // colliders shorter than this are walked over

/**
 * How much one mouse event is allowed to turn the view.
 *
 * A flat per-event cap would clip a genuine flick, and a pure rate limit hands
 * out a huge allowance after an idle gap. So the budget is the rate times the
 * time since the last event, held between a floor and a ceiling:
 *
 *   - fast mouse, ~1 ms between events: the floor applies. A real 180-degree
 *     flick at 1000 Hz is under 0.07 rad per event, far below it.
 *   - a stalled frame, tens of ms: the ceiling applies, still allowing a very
 *     large legitimate turn in one go.
 *   - a driver spike of several thousand pixels implies hundreds of rad/s and
 *     is cut in every case.
 */
const MAX_TURN_RATE = 100;      // rad per second
const MIN_TURN_BUDGET = 0.35;   // rad, ~20 degrees
const MAX_TURN_BUDGET = 2.0;    // rad, ~115 degrees

/**
 * Turns key input into a world-space direction.
 *
 * With rotation order YXZ, a yaw of `y` points the camera along
 * forward = (-sin y, 0, -cos y) and right = (cos y, 0, -sin y).
 * `iz` is -1 for W and +1 for S, so the forward term is scaled by -iz.
 *
 * @param {number} ix  -1 = left (A), +1 = right (D)
 * @param {number} iz  -1 = forward (W), +1 = back (S)
 * @param {number} yaw radians
 * @returns {{x: number, z: number}} unit-length, or {0,0} when no key is down
 */
/**
 * Advances the head bob one frame.
 *
 * `amount` is what fades, never `phase`. Decaying the phase instead sweeps the
 * sine through whole cycles in a single frame, which reads as the camera
 * snapping just before it stops.
 *
 * @param {{phase: number, amount: number}} bob
 * @param {object} step
 * @param {number} step.speed      current horizontal speed, m/s
 * @param {number} step.walkSpeed  the speed a full-strength bob corresponds to
 * @param {boolean} step.running
 * @param {number} step.dt         seconds
 */
export function advanceBob(bob, { speed, walkSpeed, running, dt }) {
  const drive = Math.min(1, speed / Math.max(0.001, walkSpeed));
  const rate = running ? config.bobRunRate : config.bobRate;
  const k = 1 - Math.exp(-9 * dt);
  return {
    // Stepping slows with the player rather than stopping dead.
    phase: (bob.phase + dt * rate * drive) % (Math.PI * 2),
    amount: bob.amount + (drive - bob.amount) * k,
  };
}

/** Vertical eye offset for a bob state. */
export function bobOffset(bob) {
  return Math.sin(bob.phase * 2) * config.bobHeight * bob.amount;
}

export function moveVector(ix, iz, yaw) {
  const len = Math.hypot(ix, iz);
  if (len === 0) return { x: 0, z: 0 };
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return {
    x: (ix * cos + iz * sin) / len,
    z: (-ix * sin + iz * cos) / len,
  };
}

export class PlayerController {
  constructor(canvas) {
    this.canvas = canvas;
    this.camera = new THREE.PerspectiveCamera(config.fov, 16 / 9, 0.08, 220);

    this.position = new THREE.Vector3(0, 0, 0);   // feet
    this.yaw = 0;
    this.pitch = 0;
    this.enabled = false;
    this.colliders = [];
    this.bounds = null;                            // optional world clamp

    this.keys = new Set();
    this.velocity = new THREE.Vector3();
    this.bob = { phase: 0, amount: 0 };
    /** 0 standing, 1 fully crouched; eased, never snapped. */
    this.crouch = 0;
    // Scratch vectors: update() runs every frame, and allocating there feeds
    // the collector until it pauses mid-turn.
    this.$target = new THREE.Vector3();
    this.$step = new THREE.Vector3();
    this.wantsLock = false;
    this.lastLockAttempt = 0;
    this.skipNextMouse = false;
    this.lastMouseAt = performance.now();
    this.rawInput = false;       // true once the OS gives us unaccelerated deltas
    this.maxMouseDelta = 0;      // diagnostics, read by the stats overlay
    this.spikes = 0;

    this.#bindInput();
  }

  #bindInput() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.#relockOnGesture();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pointerdown', () => this.#relockOnGesture());

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      document.body.classList.toggle('pointer-locked', locked);
      if (!locked) this.keys.clear();
      // The first move after the pointer is captured carries the jump from
      // wherever the cursor happened to be, which reads as the camera snapping.
      if (locked) this.skipNextMouse = true;
    });

    // A rejected request is normal (Chrome refuses for ~1s after the user
    // presses Esc); the gesture fallback picks it up, so stay quiet about it.
    document.addEventListener('pointerlockerror', () => {});

    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== this.canvas) return;
      if (this.skipNextMouse) { this.skipNextMouse = false; return; }

      this.maxMouseDelta = Math.max(this.maxMouseDelta, Math.abs(e.movementX), Math.abs(e.movementY));

      const now = performance.now();
      const gap = Math.max(0, (now - this.lastMouseAt) / 1000);
      this.lastMouseAt = now;
      const maxTurn = Math.min(MAX_TURN_BUDGET, Math.max(MIN_TURN_BUDGET, MAX_TURN_RATE * gap));

      const s = settings.mouseSensitivity;
      const dx = Math.max(-maxTurn, Math.min(maxTurn, e.movementX * s));
      const dy = Math.max(-maxTurn, Math.min(maxTurn, e.movementY * s));
      if (Math.abs(e.movementX * s) > maxTurn || Math.abs(e.movementY * s) > maxTurn) this.spikes++;

      this.yaw -= dx;
      this.pitch -= dy;
      const limit = Math.PI / 2 - 0.02;
      this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    });
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  /**
   * Ask for pointer lock and keep wanting it.
   *
   * The browser only grants pointer lock off a user gesture, so a request made
   * after an awaited fade can be refused. `wantsLock` records the intent and
   * the next key press or click takes the lock back — the player never has to
   * click deliberately to resume, walking forward is enough.
   */
  acquireLock() {
    this.wantsLock = true;
    this.#tryLock();
  }

  /** Hand the cursor to the UI. Nothing will re-take it until acquireLock(). */
  releaseLock() {
    this.wantsLock = false;
    // Unconditionally, not `if (this.locked)`. `locked` asks whether
    // `document.pointerLockElement` *is this canvas*, and WebView2 does not
    // promise to answer with the element that took the lock — so in the exe the
    // test came out false while the pointer was really still captured, the exit
    // was skipped, and the card table was played with no cursor at all. A real
    // lock hides the cursor at the OS level, which is why no CSS on the table
    // could put it back. Exiting a document that holds no lock is a no-op.
    const drop = () => { try { document.exitPointerLock?.(); } catch { /* nothing was held */ } };
    drop();
    // And once more on the next task. In the exe the cursor did not come back
    // until the player pressed Esc, which is Chromium's own way out of a lock —
    // so the first exit was either skipped or ignored. Asking a second time
    // costs nothing when the first one worked: exiting an unlocked document is
    // a no-op, and this only runs where the game is handing the mouse to a
    // panel anyway.
    setTimeout(() => { if (document.pointerLockElement) drop(); }, 0);
    // Drop the class here rather than waiting for `pointerlockchange`: if that
    // event does not arrive, `body.pointer-locked { cursor: none }` keeps the
    // cursor hidden over a panel that is played with the mouse.
    document.body.classList.remove('pointer-locked');
  }

  /**
   * Takes the pointer, asking for *unadjusted* movement first.
   *
   * By default the browser hands us deltas that the OS has already run through
   * its pointer-acceleration curve. That curve is non-linear, so a fast flick
   * is multiplied out of proportion to the physical movement and reads as the
   * camera snapping. `unadjustedMovement` asks for raw counts instead, which is
   * what a shooter wants. Not every platform supports it, hence the fallback.
   */
  #tryLock() {
    if (!this.wantsLock || this.locked || document.hidden) return;
    const now = performance.now();
    if (now - this.lastLockAttempt < 250) return;   // Chrome rate-limits these
    this.lastLockAttempt = now;

    const plain = () => {
      try {
        const p = this.canvas.requestPointerLock?.();
        this.rawInput = false;
        p?.catch?.(() => {});
      } catch { /* refused; the next gesture tries again */ }
    };

    try {
      const p = this.canvas.requestPointerLock?.({ unadjustedMovement: true });
      if (p?.then) {
        p.then(() => { this.rawInput = true; }).catch(() => plain());
      } else {
        this.rawInput = true;   // older API: no promise, assume it took
      }
    } catch {
      plain();
    }
  }

  #relockOnGesture() {
    this.#tryLock();
  }

  /** Places the player and points them at a yaw, in radians. */
  spawn({ position, yaw = 0 }) {
    this.position.copy(position);
    this.yaw = yaw;
    this.pitch = 0;
    this.velocity.set(0, 0, 0);
    this.#syncCamera();
  }

  setWorld({ colliders, bounds = null, floorY = 0, pace = null }) {
    this.colliders = colliders;
    this.bounds = bounds;
    this.floorY = floorY;
    this.pace = pace ?? { walk: config.walkSpeed, run: config.runSpeed };
  }

  #syncCamera() {
    this.camera.position.set(
      this.position.x,
      this.position.y + config.eyeHeight - config.crouchDrop * this.crouch + this.bobOffset,
      this.position.z,
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  get bobOffset() {
    return bobOffset(this.bob);
  }

  update(dt) {
    if (!this.enabled || !this.locked) {
      // Still ease the bob out, or the camera holds a frozen offset while a
      // dialogue is up and then twitches when control comes back.
      this.velocity.set(0, 0, 0);
      this.#stepBob(dt, false);
      // Stand back up while a panel has the controls: a camera left crouched
      // under a dialogue comes back to a scene shot from the wrong height.
      this.#stepCrouch(dt, false);
      this.#syncCamera();
      return;
    }

    let ix = 0;
    let iz = 0;
    for (const code of this.keys) {
      if (KEY_FORWARD.has(code)) iz -= 1;
      else if (KEY_BACK.has(code)) iz += 1;
      else if (KEY_LEFT.has(code)) ix -= 1;
      else if (KEY_RIGHT.has(code)) ix += 1;
    }

    // Crouching is a posture, not a camera filter. Shift is not read at all
    // while Ctrl is down — nobody sprints in a duck-walk — and the pace falls
    // off with the head rather than at a threshold, so `this.crouch` and not the
    // key: standing back up eases the speed back with the eye instead of
    // returning it a frame before the camera has moved.
    const crouching = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const running = !crouching && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    const pace = this.pace ?? { walk: config.walkSpeed, run: config.runSpeed };
    const speed = (running ? pace.run : pace.walk)
      * (1 - (1 - config.crouchPace) * this.crouch);

    const dir = moveVector(ix, iz, this.yaw);
    this.$target.set(dir.x * speed, 0, dir.z * speed);

    // Snappy but not instant, so stopping has a little weight to it.
    const smooth = 1 - Math.exp(-14 * dt);
    this.velocity.lerp(this.$target, smooth);

    this.$step.copy(this.velocity).multiplyScalar(dt);
    this.#moveAxis('x', this.$step.x);
    this.#moveAxis('z', this.$step.z);

    if (this.bounds) {
      this.position.x = THREE.MathUtils.clamp(this.position.x, this.bounds.min.x, this.bounds.max.x);
      this.position.z = THREE.MathUtils.clamp(this.position.z, this.bounds.min.z, this.bounds.max.z);
    }
    this.position.y = this.floorY ?? 0;

    this.#stepBob(dt, running);
    this.#stepCrouch(dt, crouching);
    this.#syncCamera();
  }

  /**
   * Eases the head down and back up. Ctrl lowers the camera and slows the walk
   * (`config.crouchPace`, applied above); the collider and the reach stay the
   * standing ones, so crouching still cannot get the player under or through
   * anything.
   */
  #stepCrouch(dt, down) {
    const k = 1 - Math.exp(-12 * dt);
    this.crouch += ((down ? 1 : 0) - this.crouch) * k;
  }

  #stepBob(dt, running) {
    const pace = this.pace ?? { walk: config.walkSpeed, run: config.runSpeed };
    this.bob = advanceBob(this.bob, {
      speed: Math.hypot(this.velocity.x, this.velocity.z),
      walkSpeed: pace.walk,
      running,
      dt,
    });
  }

  #moveAxis(axis, amount) {
    if (amount === 0) return;
    this.position[axis] += amount;
    this.#resolve();
  }

  /** Pushes the player circle out of any collider it overlaps in XZ. */
  #resolve() {
    const r = config.playerRadius;
    const p = this.position;
    const feet = p.y + STEP_HEIGHT;
    const head = p.y + config.eyeHeight + 0.12;

    for (const b of this.colliders) {
      if (b.max.y < feet || b.min.y > head) continue;   // over it, or under it

      const minX = b.min.x - r;
      const maxX = b.max.x + r;
      const minZ = b.min.z - r;
      const maxZ = b.max.z + r;
      if (p.x <= minX || p.x >= maxX || p.z <= minZ || p.z >= maxZ) continue;

      const dLeft = p.x - minX;
      const dRight = maxX - p.x;
      const dBack = p.z - minZ;
      const dFront = maxZ - p.z;
      const m = Math.min(dLeft, dRight, dBack, dFront);
      if (m === dLeft) p.x = minX;
      else if (m === dRight) p.x = maxX;
      else if (m === dBack) p.z = minZ;
      else p.z = maxZ;
    }
  }
}
