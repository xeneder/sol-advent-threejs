// The apartment's consumer electronics.
//
// Everything here is a beige box that has been in a hot flat for eight years.
// The silhouettes carry the period: a CRT is a wedge, not a slab; a desktop PC
// lies down and the monitor stands on it; nothing is thin.
//
// Screens are `extras`: they stay off the atlas and keep their own unlit
// material, because `game.js` drives their colour directly as the television
// and the terminal come on.

import * as THREE from 'three';
import { Mesh } from '../mesh.js';
import { box, taper, prism, plate, frame, hull8, slats, cable, place, PAIR_X } from '../shapes.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

/** Screens and indicator lamps: drawn unlit so the room's light cannot dim them. */
const screenMat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });

// --- CRT television --------------------------------------------------------

/**
 * 21" set, 1989 vintage. Screen faces +Z; the cabinet narrows toward its back
 * the way a real tube forces it to, which is most of what makes it read as a
 * CRT rather than a flat panel from across the room.
 */
export const CRT_TV = {
  id: 'crt_tv',
  set: 'apartment',
  size: [0.86, 0.70, 0.66],
  tint: 0x8b8375,
  build() {
    const m = new Mesh('crt_tv');
    const FRONT = 0.33, BACK = -0.33;

    // One cabinet down to the stand, not a cabinet standing on a narrower
    // plinth. The plinth was inset at the front and proud at the back, so the
    // step round it was an open hole looking up into the set from either side.
    // Closing that with extra faces works and costs a whole doubling of the
    // sheet; deleting the step costs nothing, and the plinth was always going
    // to be a band of darker plastic in the texture rather than a real ledge.
    // The two sides share one island. They are mirror images and get painted
    // identically, and five separate faces stack 133 texels tall against a
    // 128-texel sheet — pairing them is the difference between this prop
    // fitting 128x128 and being handed a half-empty 128x256 canvas.
    hull8(m, {
      name: 'body',
      faces: ['px', 'nx', 'py', 'nz'],
      island: PAIR_X('body'),
      pts: [
        v(-0.36, 0, BACK), v(0.36, 0, BACK), v(0.43, 0, FRONT), v(-0.43, 0, FRONT),
        v(-0.34, 0.68, BACK), v(0.34, 0.68, BACK), v(0.41, 0.70, FRONT), v(-0.41, 0.70, FRONT),
      ],
    });

    // The front is a bezel with the tube recessed behind it, not a flat face.
    // Its outer size is exactly the cabinet's front face, because the cabinet
    // does not emit one — the bezel IS the front. When the plinth went away and
    // the cabinet grew down to y = 0, this stayed 0.65 tall and left a 5 cm
    // open strip along the bottom of the set that only the backface overlay
    // showed.
    frame(m, {
      name: 'bezel',
      outer: [0.86, 0.70], inner: [0.58, 0.42],
      pos: [0, 0.35, FRONT], facing: 'pz',
      depth: 0.05, innerScale: 0.94, innerOffset: [-0.06, 0.07],
    });

    // Speaker cloth and the control flap, both flat: at 64 texels a metre this
    // face is 55 pixels across and any real relief here would be invisible.
    plate(m, { name: 'speaker', w: 0.11, h: 0.36, pos: [0.325, 0.40, FRONT + 0.002] });
    plate(m, { name: 'controls', w: 0.30, h: 0.075, pos: [-0.12, 0.105, FRONT + 0.002] });

    // Two tuning knobs, lying on their sides so they face the room.
    for (const x of [0.09, 0.155]) {
      const knob = new Mesh('knob');
      prism(knob, { name: 'knob', r0: 0.026, r1: 0.023, h: 0.022, sides: 6, caps: ['py'] });
      place(m, knob, { pos: [x, 0.105, FRONT], rot: [-Math.PI / 2, 0, 0] });
    }

    box(m, { name: 'antbase', size: [0.11, 0.03, 0.09], pos: [-0.02, 0.68, -0.16], faces: ['px', 'nx', 'py', 'pz', 'nz'] });
    for (const [tilt, lean] of [[0.55, 0.22], [-0.55, -0.22]]) {
      const rod = new Mesh('rod');
      prism(rod, { name: 'rod', r0: 0.010, r1: 0.006, h: 0.44, sides: 4, caps: [] });
      place(m, rod, { pos: [-0.02, 0.71, -0.16], rot: [lean, 0, tilt] });
    }

    const glass = new Mesh('glass');
    plate(glass, { name: 'glass', w: 0.545, h: 0.395, pos: [-0.06, 0.42, FRONT - 0.048] });
    return { mesh: m, extras: [{ name: 'screen', mesh: glass, material: screenMat(0x14171a) }] };
  },
};

// --- Television stand ------------------------------------------------------

export const TV_STAND = {
  id: 'tv_stand',
  set: 'apartment',
  size: [1.10, 0.52, 0.50],
  tint: 0x4a3b2b,
  build() {
    const m = new Mesh('tv_stand');
    // The stand is open at the front, so the underside of its top is in plain
    // view whenever the player walks up to the television.
    box(m, { name: 'top', size: [1.10, 0.04, 0.50], pos: [0, 0.48, 0] });
    for (const x of [-0.53, 0.53]) {
      box(m, { name: 'side', size: [0.04, 0.44, 0.50], pos: [x, 0.04, 0], faces: ['px', 'nx', 'pz', 'nz'] });
    }
    box(m, { name: 'back', size: [1.02, 0.42, 0.02], pos: [0, 0.04, -0.24], faces: ['pz'] });
    box(m, { name: 'shelf', size: [1.02, 0.03, 0.44], pos: [0, 0.21, 0.01], faces: ['py', 'ny', 'pz'] });
    // `py` is the floor of the cabinet, not a hidden face: the stand is open at
    // the front and the player looks straight into it from two metres away.
    box(m, { name: 'plinth', size: [1.04, 0.04, 0.44], pos: [0, 0, 0], faces: ['px', 'nx', 'py', 'pz', 'nz'] });
    return { mesh: m };
  },
};

// --- CRT monitor -----------------------------------------------------------

export const CRT_MONITOR = {
  id: 'crt_monitor',
  set: 'apartment',
  size: [0.42, 0.49, 0.42],
  tint: 0xa79c85,
  build() {
    const m = new Mesh('crt_monitor');
    const FRONT = 0.20, BACK = -0.22;

    taper(m, { name: 'base', bottom: [0.38, 0.34], top: [0.34, 0.30], h: 0.045, faces: ['px', 'nx', 'py', 'pz', 'nz'] });
    prism(m, { name: 'swivel', r0: 0.10, r1: 0.09, h: 0.035, sides: 8, pos: [0, 0.045, -0.01], caps: ['py'] });

    // Barely tapered, and level across the top. The first attempt narrowed the
    // back by 6 cm and lifted the front edge, which turned the tube into a
    // wedge pointing at the player instead of a monitor standing on a desk.
    // The tube overhangs the swivel it stands on by 15 cm all round.
    hull8(m, {
      name: 'tube',
      faces: ['px', 'nx', 'py', 'ny', 'nz'],
      pts: [
        v(-0.17, 0.08, BACK), v(0.17, 0.08, BACK), v(0.20, 0.08, FRONT), v(-0.20, 0.08, FRONT),
        v(-0.17, 0.43, BACK), v(0.17, 0.43, BACK), v(0.20, 0.44, FRONT), v(-0.20, 0.44, FRONT),
      ],
    });

    frame(m, {
      name: 'bezel',
      outer: [0.40, 0.38], inner: [0.29, 0.23],
      pos: [0, 0.26, FRONT], facing: 'pz',
      depth: 0.035, innerScale: 0.94, innerOffset: [0, 0.03],
    });
    plate(m, { name: 'badge', w: 0.30, h: 0.040, pos: [0, 0.113, FRONT + 0.002] });

    const glass = new Mesh('glass');
    plate(glass, { name: 'glass', w: 0.272, h: 0.215, pos: [0, 0.29, FRONT - 0.031] });
    return { mesh: m, extras: [{ name: 'screen', mesh: glass, material: screenMat(0x14171a) }] };
  },
};

// --- Beige desktop PC ------------------------------------------------------

export const BEIGE_PC = {
  id: 'beige_pc',
  set: 'apartment',
  size: [0.42, 0.16, 0.50],
  tint: 0xa79c85,
  build() {
    const m = new Mesh('beige_pc');
    const FRONT = 0.25;
    box(m, { name: 'case', size: [0.42, 0.16, 0.50], pos: [0, 0, 0], faces: ['px', 'nx', 'py', 'ny', 'nz'] });
    // The front is a recessed bay panel; the drives live inside the recess.
    frame(m, {
      name: 'face',
      outer: [0.42, 0.16], inner: [0.34, 0.085],
      pos: [0, 0.08, FRONT], facing: 'pz',
      depth: 0.014, innerScale: 0.97, innerOffset: [-0.02, 0.018],
    });
    plate(m, { name: 'bay5', w: 0.148, h: 0.032, pos: [-0.055, 0.113, FRONT - 0.012] });
    plate(m, { name: 'bay3', w: 0.100, h: 0.024, pos: [-0.079, 0.070, FRONT - 0.012] });
    box(m, { name: 'power', size: [0.030, 0.014, 0.010], pos: [0.155, 0.100, FRONT - 0.004], faces: ['px', 'nx', 'py', 'ny', 'pz'] });
    box(m, { name: 'turbo', size: [0.022, 0.010, 0.008], pos: [0.155, 0.062, FRONT - 0.003], faces: ['px', 'nx', 'py', 'pz'] });
    return { mesh: m };
  },
};

// --- Modem -----------------------------------------------------------------

export const MODEM = {
  id: 'modem',
  set: 'apartment',
  size: [0.30, 0.055, 0.22],
  tint: 0x8d846f,
  build() {
    const m = new Mesh('modem');
    taper(m, {
      name: 'body', bottom: [0.30, 0.22], top: [0.285, 0.205], h: 0.055,
      faces: ['px', 'nx', 'py', 'pz', 'nz'],
    });
    // The cable is what tells you this thing is plugged into a wall, which is
    // the whole point of the object on Day 2. One tube along a path, not two
    // rotated sticks: the sticks left a centimetre of daylight at the bend.
    cable(m, {
      name: 'lead',
      r: 0.006,
      points: [[0.09, 0.030, -0.105], [0.085, 0.022, -0.19], [0.06, 0.007, -0.27], [0.02, 0.005, -0.33]],
    });

    const leds = new Mesh('leds');
    plate(leds, { name: 'leds', w: 0.17, h: 0.014, pos: [-0.045, 0.030, 0.1105] });
    return { mesh: m, extras: [{ name: 'leds', mesh: leds, material: screenMat(0x2a1a10) }] };
  },
};

// --- Keyboard --------------------------------------------------------------

export const KEYBOARD = {
  id: 'keyboard',
  set: 'apartment',
  size: [0.46, 0.034, 0.17],
  tint: 0xa79c85,
  build() {
    const m = new Mesh('keyboard');
    // Wedge: the back edge stands taller than the front, as every keyboard of
    // the period did on its flip-out feet.
    hull8(m, {
      name: 'case',
      faces: ['px', 'nx', 'py', 'pz', 'nz'],
      pts: [
        v(-0.23, 0, -0.085), v(0.23, 0, -0.085), v(0.23, 0, 0.085), v(-0.23, 0, 0.085),
        v(-0.23, 0.034, -0.085), v(0.23, 0.034, -0.085), v(0.23, 0.018, 0.085), v(-0.23, 0.018, 0.085),
      ],
    });
    plate(m, { name: 'keys', w: 0.42, h: 0.135, pos: [0, 0.028, 0.004], facing: 'py' });
    cable(m, {
      name: 'lead',
      r: 0.005,
      points: [[0, 0.014, -0.082], [0.02, 0.009, -0.15], [0.06, 0.005, -0.21]],
    });
    return { mesh: m };
  },
};

// --- Mouse and pad ---------------------------------------------------------

export const MOUSE_PAD = {
  id: 'mouse_pad',
  set: 'apartment',
  size: [0.22, 0.032, 0.19],
  tint: 0x9d947f,
  build() {
    const m = new Mesh('mouse_pad');
    box(m, { name: 'pad', size: [0.22, 0.004, 0.19], pos: [0, 0, 0], faces: ['px', 'nx', 'py', 'pz', 'nz'] });
    taper(m, {
      name: 'mouse', bottom: [0.056, 0.096], top: [0.050, 0.080], h: 0.028,
      pos: [0.01, 0.004, -0.01], faces: ['px', 'nx', 'py', 'pz', 'nz'],
    });
    cable(m, {
      name: 'lead',
      r: 0.004,
      points: [[0.01, 0.024, -0.055], [0.015, 0.014, -0.10], [-0.01, 0.005, -0.15]],
    });
    return { mesh: m };
  },
};

// --- Telephone -------------------------------------------------------------

export const DESK_PHONE = {
  id: 'desk_phone',
  set: 'apartment',
  size: [0.24, 0.115, 0.22],
  tint: 0x4a463e,
  build() {
    const m = new Mesh('desk_phone');
    hull8(m, {
      name: 'base',
      faces: ['px', 'nx', 'py', 'pz', 'nz'],
      pts: [
        v(-0.12, 0, -0.11), v(0.12, 0, -0.11), v(0.12, 0, 0.11), v(-0.12, 0, 0.11),
        v(-0.115, 0.075, -0.105), v(0.115, 0.075, -0.105), v(0.115, 0.048, 0.105), v(-0.115, 0.048, 0.105),
      ],
    });
    plate(m, { name: 'keypad', w: 0.105, h: 0.13, pos: [0.045, 0.063, 0.006], facing: 'py' });

    // Handset resting in its cradle, across the back of the base.
    box(m, { name: 'bar', size: [0.185, 0.030, 0.040], pos: [-0.01, 0.080, -0.058], faces: ['px', 'nx', 'py', 'pz', 'nz'] });
    // The cups straddle the bar rather than starting level with it, so the
    // handset reads as one object lying in a cradle.
    for (const x of [-0.090, 0.070]) {
      taper(m, {
        name: 'cup', bottom: [0.054, 0.060], top: [0.064, 0.070], h: 0.044,
        pos: [x, 0.072, -0.058], faces: ['px', 'nx', 'py', 'pz', 'nz'],
      });
    }
    cable(m, {
      name: 'cord',
      r: 0.007,
      points: [[-0.114, 0.092, -0.058], [-0.155, 0.070, -0.045], [-0.168, 0.032, -0.015], [-0.150, 0.008, 0.02]],
    });
    return { mesh: m };
  },
};

// --- Window air conditioner ------------------------------------------------

/**
 * The flat's heartbeat: it stutters through Day 2 and is silent by Day 3, so
 * its louvres are real geometry — they are the part the player watches.
 */
export const WINDOW_AC = {
  id: 'window_ac',
  set: 'apartment',
  size: [0.90, 0.50, 0.42],
  tint: 0x8a8579,
  build() {
    const m = new Mesh('window_ac');
    const FRONT = 0.21;
    box(m, { name: 'shell', size: [0.90, 0.50, 0.42], pos: [0, 0, 0], faces: ['px', 'nx', 'py', 'ny', 'nz'] });
    frame(m, {
      name: 'grille', outer: [0.90, 0.50], inner: [0.72, 0.32],
      pos: [0, 0.25, FRONT], facing: 'pz', depth: 0.035, innerScale: 0.96, innerOffset: [-0.04, 0.02],
    });
    slats(m, {
      name: 'louvre', count: 4, size: [0.70, 0.022, 0.040],
      pos: [-0.04, 0.155, FRONT - 0.028], step: 0.072, tilt: 0.42,
      faces: ['py', 'ny', 'pz', 'nz'],
    });
    plate(m, { name: 'panel', w: 0.135, h: 0.28, pos: [0.375, 0.25, FRONT + 0.002] });
    return { mesh: m };
  },
};

// --- Desk lamp (the desk needs a light source that is not the sun)

export const DESK_LAMP = {
  id: 'desk_lamp',
  set: 'apartment',
  size: [0.20, 0.40, 0.34],
  tint: 0x6e6a5e,
  build() {
    const m = new Mesh('desk_lamp');
    // Built on axes rather than on chained rotations: the first version put
    // three Euler angles in a row and the shade ended up beside the arm.
    prism(m, { name: 'foot', r0: 0.090, r1: 0.082, h: 0.024, pos: [0, 0, -0.06], sides: 6, caps: ['py'] });
    prism(m, { name: 'stem', r0: 0.014, r1: 0.012, h: 0.33, pos: [0, 0.024, -0.06], sides: 4, caps: [] });

    // Arm laid along +Z: rotating the prism's own +Y by a quarter turn about X.
    const arm = new Mesh('arm');
    prism(arm, { name: 'arm', r0: 0.012, h: 0.22, sides: 4, caps: [] });
    place(m, arm, { pos: [0, 0.345, -0.06], rot: [Math.PI / 2, 0, 0] });

    // Shade hanging mouth-down under the far end of the arm.
    prism(m, {
      name: 'shade', r0: 0.088, r1: 0.046, h: 0.105,
      pos: [0, 0.225, 0.14], sides: 6, caps: ['py'],
    });

    const bulb = new Mesh('bulb');
    plate(bulb, { name: 'bulb', w: 0.10, h: 0.10, pos: [0, 0.232, 0.14], facing: 'ny' });
    return { mesh: m, extras: [{ name: 'bulb', mesh: bulb, material: screenMat(0x3a352a) }] };
  },
};

export const ELECTRONICS = [
  CRT_TV, TV_STAND, CRT_MONITOR, BEIGE_PC, MODEM,
  KEYBOARD, MOUSE_PAD, DESK_PHONE, WINDOW_AC, DESK_LAMP,
];
