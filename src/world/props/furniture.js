// The flat's furniture, its door and window, and the three objects the
// story puts on the floor.
//
// The room is 7 m by 5 m and the player walks it for three days, so these carry
// more screen time than anything else in the game. They are also the props that
// set the scale everything else is judged against: the bed is 2 m, the desk is
// 0.74 m high, and a prop that disagrees with those reads as wrong even when
// nothing else is.

import * as THREE from 'three';
import { Mesh } from '../mesh.js';
import { box, taper, prism, plate, hull8, slats, legs, place } from '../shapes.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const SIDES = ['px', 'nx', 'pz', 'nz'];
const NO_BOTTOM = ['px', 'nx', 'py', 'pz', 'nz'];

// --- Bed -------------------------------------------------------------------

/** Single bed, headboard at -Z. Slept in and not made. */
export const BED = {
  id: 'bed',
  set: 'apartment',
  size: [1.05, 0.75, 2.00],
  tint: 0x4a3b2b,
  build() {
    const m = new Mesh('bed');
    box(m, { name: 'headboard', size: [1.05, 0.72, 0.06], pos: [0, 0.06, -0.97], faces: NO_BOTTOM });
    box(m, { name: 'footboard', size: [1.05, 0.40, 0.06], pos: [0, 0.06, 0.97], faces: NO_BOTTOM });
    for (const x of [-0.50, 0.50]) {
      box(m, { name: 'rail', size: [0.05, 0.20, 1.88], pos: [x, 0.10, 0], faces: SIDES });
    }
    legs(m, { name: 'leg', spanX: 1.00, spanZ: 1.90, h: 0.10, thick: 0.07 });

    box(m, { name: 'mattress', size: [0.98, 0.17, 1.88], pos: [0, 0.30, 0], faces: NO_BOTTOM });
    // Blanket pushed down the bed and pillow bunched at the head: the shape of
    // the bedding is the only thing in the flat that says somebody lives here.
    hull8(m, {
      name: 'blanket',
      faces: NO_BOTTOM,
      pts: [
        v(-0.50, 0.46, -0.30), v(0.50, 0.46, -0.30), v(0.50, 0.46, 0.94), v(-0.50, 0.46, 0.94),
        v(-0.48, 0.53, -0.24), v(0.48, 0.56, -0.24), v(0.50, 0.50, 0.94), v(-0.50, 0.50, 0.94),
      ],
    });
    taper(m, {
      name: 'pillow', bottom: [0.56, 0.30], top: [0.50, 0.24], h: 0.10,
      pos: [-0.02, 0.47, -0.66], faces: NO_BOTTOM,
    });
    return { mesh: m };
  },
};

// --- Nightstand ------------------------------------------------------------

export const NIGHTSTAND = {
  id: 'nightstand',
  set: 'apartment',
  size: [0.50, 0.55, 0.45],
  tint: 0x6a5540,
  build() {
    const m = new Mesh('nightstand');
    box(m, { name: 'carcass', size: [0.50, 0.49, 0.45], pos: [0, 0.06, 0], faces: NO_BOTTOM });
    box(m, { name: 'plinth', size: [0.46, 0.06, 0.41], pos: [0, 0, 0], faces: SIDES });
    box(m, { name: 'drawer', size: [0.44, 0.15, 0.02], pos: [0, 0.32, 0.225], faces: NO_BOTTOM });
    box(m, { name: 'pull', size: [0.13, 0.022, 0.030], pos: [0, 0.385, 0.245], faces: NO_BOTTOM });
    return { mesh: m };
  },
};

// --- Desk ------------------------------------------------------------------

export const DESK = {
  id: 'desk',
  set: 'apartment',
  size: [1.90, 0.74, 0.72],
  tint: 0x6a5540,
  build() {
    const m = new Mesh('desk');
    box(m, { name: 'top', size: [1.90, 0.045, 0.72], pos: [0, 0.695, 0], faces: NO_BOTTOM });
    box(m, { name: 'apron', size: [1.20, 0.10, 0.03], pos: [-0.32, 0.575, -0.32], faces: ['py', 'ny', 'pz', 'nz'] });
    for (const x of [-0.90, -0.06]) {
      box(m, { name: 'leg', size: [0.06, 0.695, 0.06], pos: [x, 0, 0.30], faces: SIDES });
      box(m, { name: 'leg', size: [0.06, 0.695, 0.06], pos: [x, 0, -0.30], faces: SIDES });
    }
    // Drawer pedestal under the right half, where the box of cards ends up.
    box(m, { name: 'ped', size: [0.44, 0.635, 0.62], pos: [0.66, 0.06, -0.02], faces: NO_BOTTOM });
    box(m, { name: 'pedfoot', size: [0.40, 0.06, 0.58], pos: [0.66, 0, -0.02], faces: SIDES });
    for (const y of [0.16, 0.40]) {
      box(m, { name: 'front', size: [0.40, 0.20, 0.02], pos: [0.66, y, 0.30], faces: NO_BOTTOM });
      box(m, { name: 'pull', size: [0.14, 0.020, 0.028], pos: [0.66, y + 0.13, 0.32], faces: NO_BOTTOM });
    }
    return { mesh: m };
  },
};

// --- Low table (the one the box is opened on) -------------------------------

export const COFFEE_TABLE = {
  id: 'coffee_table',
  set: 'apartment',
  size: [1.25, 0.72, 0.80],
  tint: 0x4a3b2b,
  build() {
    const m = new Mesh('coffee_table');
    box(m, { name: 'top', size: [1.25, 0.05, 0.80], pos: [0, 0.67, 0], faces: NO_BOTTOM });
    legs(m, { name: 'leg', spanX: 1.15, spanZ: 0.70, h: 0.67, thick: 0.065, taperTo: 0.05 });
    box(m, { name: 'shelf', size: [1.05, 0.025, 0.62], pos: [0, 0.17, 0], faces: ['py', 'ny', 'pz', 'nz'] });
    return { mesh: m };
  },
};

// --- Chair -----------------------------------------------------------------

export const CHAIR = {
  id: 'chair',
  set: 'apartment',
  size: [0.45, 0.88, 0.48],
  tint: 0x6a5540,
  build() {
    const m = new Mesh('chair');
    box(m, { name: 'seat', size: [0.44, 0.05, 0.44], pos: [0, 0.43, 0], faces: NO_BOTTOM });
    for (const [x, z] of [[-0.19, 0.19], [0.19, 0.19], [-0.19, -0.19], [0.19, -0.19]]) {
      box(m, { name: 'leg', size: [0.045, 0.43, 0.045], pos: [x, 0, z], faces: SIDES });
    }
    // The back leans, which is the difference between a chair and a stool with
    // a plank behind it.
    const back = new Mesh('back');
    // `py` matters here and nowhere else on the chair: the posts stand 0.87 m
    // up and their tops clear the backrest, so the player looks straight down
    // onto them from eye height. Both posts share one island, being the same
    // stick twice.
    for (const x of [-0.19, 0.19]) {
      box(back, { name: 'post', size: [0.045, 0.44, 0.045], pos: [x, 0, 0], faces: SIDES.concat('py') });
    }
    box(back, { name: 'rest', size: [0.42, 0.11, 0.030], pos: [0, 0.29, 0], faces: NO_BOTTOM });
    box(back, { name: 'rail', size: [0.42, 0.06, 0.025], pos: [0, 0.10, 0], faces: NO_BOTTOM });
    place(m, back, { pos: [0, 0.43, -0.19], rot: [-0.14, 0, 0] });
    return { mesh: m };
  },
};

// --- Flat door -------------------------------------------------------------

export const APT_DOOR = {
  id: 'apt_door',
  set: 'apartment',
  size: [0.90, 2.00, 0.10],
  tint: 0x453626,
  build() {
    const m = new Mesh('apt_door');
    box(m, { name: 'leaf', size: [0.90, 2.00, 0.05], pos: [0, 0, 0] });
    // Two raised panels rather than two recessed ones: a raised panel is five
    // faces, a recessed one needs the leaf face cut around it.
    for (const [y, hh] of [[0.18, 0.72], [1.04, 0.76]]) {
      box(m, { name: 'panel', size: [0.62, hh, 0.014], pos: [0, y, 0.032], faces: NO_BOTTOM });
    }
    const knob = new Mesh('knob');
    prism(knob, { name: 'rose', r0: 0.045, r1: 0.040, h: 0.012, sides: 6, caps: ['py'] });
    prism(knob, { name: 'stem', r0: 0.016, h: 0.055, sides: 6, pos: [0, 0.012, 0], caps: [] });
    prism(knob, { name: 'grip', r0: 0.032, r1: 0.028, h: 0.035, sides: 6, pos: [0, 0.067, 0], caps: ['py'] });
    // +PI/2, not -PI/2: the knob was growing out of the back of the leaf while
    // the panels were on the front, so the door had its handle on the far side.
    place(m, knob, { pos: [0.34, 1.02, 0.025], rot: [Math.PI / 2, 0, 0] });
    plate(m, { name: 'lock', w: 0.055, h: 0.11, pos: [0.34, 1.22, 0.026] });
    return { mesh: m };
  },
};

// --- Venetian blinds -------------------------------------------------------

/**
 * The blinds are the only thing between the flat and a sun that is killing
 * people, so the slat run is real geometry. Each slat is two quads and no
 * edges: at 0.012 m thick an edge is under a texel and costs a third of the
 * prop for nothing.
 */
export const BLINDS = {
  id: 'blinds',
  set: 'apartment',
  size: [2.00, 1.30, 0.10],
  tint: 0xa89c85,
  build() {
    const m = new Mesh('blinds');
    box(m, { name: 'head', size: [2.04, 0.07, 0.075], pos: [0, 1.23, 0], faces: NO_BOTTOM });
    slats(m, {
      name: 'slat', count: 11, size: [1.96, 0.012, 0.062],
      pos: [0, 1.19, 0], step: -0.098, tilt: 0.42, faces: ['py', 'ny'],
    });
    box(m, { name: 'rail', size: [1.98, 0.022, 0.070], pos: [0, 0.10, 0], faces: NO_BOTTOM });
    const cord = new Mesh('cord');
    prism(cord, { name: 'cord', r0: 0.004, h: 0.80, sides: 4, caps: [] });
    place(m, cord, { pos: [0.86, 0.30, 0.03] });
    return { mesh: m };
  },
};

// --- Window frame ----------------------------------------------------------

export const WINDOW_FRAME = {
  id: 'window_frame',
  set: 'apartment',
  size: [2.10, 1.36, 0.16],
  tint: 0x6a5540,
  build() {
    const m = new Mesh('window_frame');
    // Sill slopes away so water runs off it, which is also what makes it read
    // as a sill and not a shelf.
    hull8(m, {
      name: 'sill',
      faces: NO_BOTTOM,
      pts: [
        v(-1.05, 0, -0.06), v(1.05, 0, -0.06), v(1.05, 0, 0.10), v(-1.05, 0, 0.10),
        v(-1.05, 0.06, -0.06), v(1.05, 0.06, -0.06), v(1.05, 0.038, 0.10), v(-1.05, 0.038, 0.10),
      ],
    });
    box(m, { name: 'head', size: [2.10, 0.07, 0.10], pos: [0, 1.29, 0.01], faces: NO_BOTTOM });
    for (const x of [-1.015, 1.015]) {
      box(m, { name: 'jamb', size: [0.07, 1.23, 0.10], pos: [x, 0.06, 0.01], faces: NO_BOTTOM });
    }
    box(m, { name: 'mullion', size: [0.05, 1.23, 0.06], pos: [0, 0.06, 0.01], faces: NO_BOTTOM });
    return { mesh: m };
  },
};

// --- Doormat ---------------------------------------------------------------

export const DOOR_MAT = {
  id: 'door_mat',
  set: 'apartment',
  size: [0.90, 0.025, 0.60],
  tint: 0x3a3128,
  build() {
    const m = new Mesh('door_mat');
    taper(m, {
      name: 'mat', bottom: [0.90, 0.60], top: [0.86, 0.56], h: 0.022, faces: NO_BOTTOM,
    });
    return { mesh: m };
  },
};

// --- Waste bin -------------------------------------------------------------

export const WASTE_BIN = {
  id: 'waste_bin',
  set: 'apartment',
  size: [0.30, 0.32, 0.30],
  tint: 0x3c3931,
  build() {
    const m = new Mesh('waste_bin');
    prism(m, { name: 'body', r0: 0.115, r1: 0.150, h: 0.30, sides: 8, caps: ['ny'] });
    // A real inner wall from the contents up to the rim. Pushing the contents
    // up under the lip instead was a dodge: the band of wall above them still
    // faced outward, so looking into the bin showed the room through it. The
    // inner wall ends at exactly the body's rim radius, so the two meet along
    // the top edge and no capping ring is needed.
    prism(m, { name: 'fill', r0: 0.140, h: 0.001, sides: 8, pos: [0, 0.24, 0], caps: ['py'] });
    // Inset at the bottom and meeting the outer wall exactly at the rim. Laid
    // on the same radii as the body it is coincident with it for its whole
    // height, and the two surfaces fight for every pixel — which showed up as
    // the inside of the bin flickering through its own wall.
    prism(m, {
      name: 'liner', r0: 0.138, r1: 0.150, h: 0.06,
      pos: [0, 0.24, 0], sides: 8, caps: [], invert: true,
    });
    return { mesh: m };
  },
};

// --- The three things the story leaves lying about --------------------------

/** The box the cards arrive in. Day 1 turns on it, so it gets the detail. */
export const CARD_BOX = {
  id: 'card_box',
  set: 'apartment',
  size: [0.48, 0.19, 0.36],
  tint: 0x9a8a6c,
  build() {
    const m = new Mesh('card_box');
    box(m, { name: 'body', size: [0.46, 0.14, 0.34], pos: [0, 0, 0], faces: NO_BOTTOM });
    // Lid sitting slightly askew, as a lid put back in a hurry does.
    const lid = new Mesh('lid');
    box(lid, { name: 'lid', size: [0.485, 0.045, 0.365], pos: [0, 0, 0], faces: NO_BOTTOM });
    plate(lid, { name: 'label', w: 0.20, h: 0.13, pos: [0.02, 0.046, 0.01], facing: 'py' });
    place(m, lid, { pos: [0.012, 0.14, -0.008], rot: [0, 0.055, 0] });
    // Packing tape over the corner: two quads that tell you it came in the post.
    plate(m, { name: 'tape', w: 0.055, h: 0.14, pos: [-0.16, 0.071, 0.171] });
    return { mesh: m };
  },
};

export const NEWSPAPER = {
  id: 'newspaper',
  set: 'apartment',
  size: [0.42, 0.035, 0.30],
  tint: 0xb8b0a0,
  build() {
    const m = new Mesh('newspaper');
    box(m, { name: 'stack', size: [0.42, 0.016, 0.30], pos: [0, 0, 0], faces: NO_BOTTOM });
    // The top sheet lifted along the fold, so it reads as folded paper rather
    // than as a tile of the floor.
    hull8(m, {
      name: 'sheet',
      faces: NO_BOTTOM,
      pts: [
        v(-0.20, 0.016, -0.14), v(0.20, 0.016, -0.14), v(0.20, 0.016, 0.14), v(-0.20, 0.016, 0.14),
        v(-0.20, 0.034, -0.14), v(0.20, 0.030, -0.14), v(0.20, 0.019, 0.14), v(-0.20, 0.021, 0.14),
      ],
    });
    return { mesh: m };
  },
};

export const NOTE = {
  id: 'note',
  set: 'apartment',
  size: [0.20, 0.016, 0.14],
  tint: 0xcfc6b2,
  build() {
    const m = new Mesh('note');
    // One corner curled off the floor: a flat rectangle at this size is
    // indistinguishable from a stain on the boards.
    hull8(m, {
      name: 'paper',
      faces: NO_BOTTOM,
      pts: [
        v(-0.10, 0, -0.07), v(0.10, 0, -0.07), v(0.10, 0, 0.07), v(-0.10, 0, 0.07),
        v(-0.10, 0.002, -0.07), v(0.10, 0.002, -0.07), v(0.10, 0.016, 0.07), v(-0.10, 0.004, 0.07),
      ],
    });
    return { mesh: m };
  },
};

export const FURNITURE = [
  BED, NIGHTSTAND, DESK, COFFEE_TABLE, CHAIR, APT_DOOR,
  BLINDS, WINDOW_FRAME, DOOR_MAT, WASTE_BIN,
  CARD_BOX, NEWSPAPER, NOTE,
];
