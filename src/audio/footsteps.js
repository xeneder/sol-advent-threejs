// When a footfall happens.
//
// Pure, and separate from `sfx.js`, for the same reason `advanceBob` is pure
// and separate from the controller: this is the half with a rule in it, and a
// rule with no side effects is one that can be stepped through and trusted.
//
// The footfall is taken from the **head bob** rather than from a timer. The bob
// is `sin(phase * 2)`, so it reaches its lowest point once every π of phase,
// and `phase` advances at `bobRate * drive` — 6.0 rad/s at a full walking pace,
// 8.4 running, and proportionally slower when the player is barely moving. That
// is a footfall every 0.52 s walking and every 0.37 s running, and it is
// already exactly what the camera is doing: a step taken off its own timer
// lands between two dips at walking speed and drifts against them at every
// other speed.
//
// The one thing the bob cannot say is when the player *stops*. Releasing the
// key decays the velocity over about 70 ms, so the phase creeps to a halt
// wherever it happens to be and the walk ends in mid-air. So a stop schedules
// one more footfall on its own: the other foot coming to rest beside the first.

/** Seconds after the player stops before the closing footfall lands. */
export const CLOSING_STEP_DELAY = 0.2;

/** Below this, in m/s, the player counts as standing still. */
const MOVING = 0.35;

export function newStepState() {
  return { next: 0, wasMoving: false, closingIn: 0, cos: 1 };
}

/**
 * Advances the footstep state one frame.
 *
 * @param {object} state       from `newStepState()`, replaced not mutated
 * @param {object} step
 * @param {number} step.speed      horizontal speed, m/s
 * @param {number} step.bobPhase   the controller's current bob phase
 * @param {number} step.dt         seconds
 * @returns {{state: object, fire: number|null}} `fire` is an index into the two
 *   footfall sounds, alternating, or null for a frame with no step on it.
 */
export function advanceSteps(state, { speed, bobPhase, dt }) {
  const moving = speed > MOVING;
  // The derivative of sin(2p) is 2cos(2p); the bob is at its lowest where that
  // crosses from negative to positive. Reading the crossing rather than the
  // value is what makes this independent of the frame rate, and the phase
  // wrapping at 2π is safe because cos is 1 on both sides of the wrap.
  const cos = Math.cos(bobPhase * 2);
  const bottomed = moving && state.cos < 0 && cos >= 0;

  let { next, closingIn, wasMoving } = state;
  let fire = null;

  if (moving) {
    // A step of its own cancels a pending closing step: the player set off
    // again before their feet came together.
    closingIn = 0;
    if (bottomed) { fire = next; next = 1 - next; }
  } else {
    if (wasMoving) closingIn = CLOSING_STEP_DELAY;
    else if (closingIn > 0) {
      closingIn -= dt;
      if (closingIn <= 0) { fire = next; next = 1 - next; closingIn = 0; }
    }
  }

  return { state: { next, wasMoving: moving, closingIn, cos }, fire };
}
