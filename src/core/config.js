// Tunables that the rest of the game reads instead of hard-coding numbers.
// Anything an artist or designer might want to nudge lives here.

export const config = {
  // --- Retro renderer ---
  // The scene renders into an offscreen target this tall (square pixels, so the
  // width follows the window aspect) and is then upscaled with NEAREST.
  // 480 is the "moderate" setting: reads as period-correct without eating text.
  internalHeight: 480,
  fov: 72,                  // wide, the way late-90s shooters framed things
  fogNear: 2,
  pixelSnap: 0,             // 0 = off. Raise to ~1.5 for PS1 vertex jitter.

  // --- Player ---
  eyeHeight: 1.62,
  // Crouch moves the camera and the pace, and nothing else: no collider change,
  // so crouching still cannot get the player under or through anything.
  // 0.55 puts the eye at 1.07, about sitting height.
  crouchDrop: 0.55,
  // Fraction of the walking pace left at a full crouch. It was 1, and Ctrl was
  // a camera filter you could hold Shift through — a duck-walk at 6.2 m/s down
  // the seafront. A crouched human manages a little under half their walking
  // speed, and cannot run at all; the second half of that is in the controller,
  // which stops reading Shift while Ctrl is down.
  crouchPace: 0.45,
  playerRadius: 0.32,
  // Indoors is cramped, so the flat gets a slower pace than the street. Worlds
  // override this through World({ pace }).
  walkSpeed: 2.7,
  runSpeed: 4.4,
  outdoorWalkSpeed: 3.8,
  outdoorRunSpeed: 6.2,
  mouseSensitivity: 0.0022,
  interactRange: 2.6,

  // --- Head bob ---
  bobHeight: 0.022,
  bobRate: 6.0,
  bobRunRate: 8.4,

  // --- Card rules ---
  deckSize: 5,
  phases: ['dawn', 'zenith', 'dusk'],
  affinityBonus: 2,

  // --- Presentation timings, in milliseconds ---
  titleHold: 2600,
  fadeMs: 700,
  glitchMs: 300,            // N009 single-frame TV break-in
};

/** Player-facing settings; persisted so a restart keeps them. */
const SETTINGS_KEY = 'sol-advent.settings';

const defaults = {
  lang: 'ru',
  crt: true,
  music: true,
  sound: true,
  internalHeight: config.internalHeight,
  mouseSensitivity: config.mouseSensitivity,
};

function load() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...defaults };
  }
}

export const settings = load();

export function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* private mode / storage disabled — settings just don't persist */
  }
}
