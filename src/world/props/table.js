// The card room: the table five matches are played across, the chair on each
// side of it, and the lamps hanging over it.
//
// There are no modelled characters, so the opponent stays the box silhouette
// `cards/table.js` already builds — nothing here touches it. What was missing
// was everything around the felt: the table had no legs and floated in a black
// void, and the three lamps were bare cones with no fitting and no flex, which
// mattered because the DRAW ending puts them out one by one.

import * as THREE from 'three';
import { Mesh } from '../mesh.js';
import { box, prism, plate, legs, place } from '../shapes.js';

const SIDES = ['px', 'nx', 'pz', 'nz'];
const NO_BOTTOM = ['px', 'nx', 'py', 'pz', 'nz'];

const glowMat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });

// --- The table ---------------------------------------------------------------

/**
 * Sized to the felt `cards/table.js` already lays cards on: the top is 2.02 by
 * 1.54 with its surface at y = 0.755, because those numbers are load-bearing —
 * COLUMN_X, HAND_Z and the camera are all written against them.
 */
export const CARD_TABLE = {
  id: 'card_table',
  set: 'table',
  size: [2.02, 0.79, 1.54],
  density: 32,
  tint: 0x2c2a24,
  build() {
    const m = new Mesh('card_table');

    // The border is four rails round an opening, not one box under a smaller
    // felt. As one box it had no top face at all: its 8 cm of exposed border
    // was a hole, and looking into it you saw the back of the felt's own side
    // faces. The camera sits 85 cm from this edge for five whole matches.
    const RAIL_TOP = 0.762;
    const RAIL_BOTTOM = 0.665;
    const RAIL_H = RAIL_TOP - RAIL_BOTTOM;
    for (const z of [-0.73, 0.73]) {
      box(m, { name: 'rail', size: [2.02, RAIL_H, 0.08], pos: [0, RAIL_BOTTOM, z] });
    }
    for (const x of [-0.97, 0.97]) {
      // The ends butt into the long rails, so they need no end caps.
      box(m, {
        name: 'railEnd', size: [0.08, RAIL_H, 1.38], pos: [x, RAIL_BOTTOM, 0],
        faces: ['px', 'nx', 'py', 'ny'],
      });
    }

    // Felt tucked a centimetre under the rails on every side, so its edges are
    // buried in solid geometry and its surface is the only thing that shows.
    // Its top is y = 0.755 exactly, which is TABLE_Y in cards/table.js — the
    // height every card position and the match camera are written against.
    box(m, { name: 'felt', size: [1.90, 0.03, 1.42], pos: [0, 0.725, 0], faces: ['py'] });

    box(m, { name: 'apron', size: [1.88, 0.19, 1.40], pos: [0, 0.535, 0], faces: SIDES.concat('ny') });
    legs(m, {
      name: 'leg', spanX: 1.76, spanZ: 1.28, h: 0.535, thick: 0.11, taperTo: 0.075,
    });
    // A stretcher between the legs, low down: it is the part that reads when
    // the lamps are out and only the floor is catching light.
    box(m, { name: 'stretch', size: [1.68, 0.07, 0.08], pos: [0, 0.18, 0] });
    return { mesh: m };
  },
};

// --- The chair on each side ---------------------------------------------------

/**
 * Heavier than the flat's kitchen chair, and used on both sides of the table —
 * one model, one texture, two placements. Nothing about a card game wants the
 * two players sitting on different furniture.
 */
export const TABLE_CHAIR = {
  id: 'table_chair',
  set: 'table',
  size: [0.52, 0.98, 0.54],
  density: 48,
  tint: 0x1c1913,
  build() {
    const m = new Mesh('table_chair');
    box(m, { name: 'seat', size: [0.50, 0.07, 0.50], pos: [0, 0.44, 0], faces: NO_BOTTOM });
    box(m, { name: 'skirt', size: [0.46, 0.05, 0.46], pos: [0, 0.39, 0], faces: SIDES });
    for (const [x, z] of [[-0.21, 0.21], [0.21, 0.21], [-0.21, -0.21], [0.21, -0.21]]) {
      box(m, { name: 'leg', size: [0.055, 0.39, 0.055], pos: [x, 0, z], faces: SIDES });
    }
    const back = new Mesh('back');
    for (const x of [-0.21, 0.21]) {
      box(back, { name: 'post', size: [0.055, 0.54, 0.055], pos: [x, 0, 0], faces: SIDES });
    }
    box(back, { name: 'crest', size: [0.50, 0.14, 0.045], pos: [0, 0.40, 0], faces: NO_BOTTOM });
    box(back, { name: 'splat', size: [0.20, 0.30, 0.030], pos: [0, 0.08, 0], faces: NO_BOTTOM });
    place(m, back, { pos: [0, 0.44, -0.21], rot: [-0.10, 0, 0] });
    return { mesh: m };
  },
};

// --- The lamp over the felt ---------------------------------------------------

/**
 * Three of these hang over the table. Only the middle one burns for an ordinary
 * keeper's match; the observatory lights the outer pair for the final game, and
 * the DRAW ending takes all three out.
 *
 * Origin is the ceiling rose, so the prop hangs DOWN from where it is placed —
 * the one prop in the game whose origin is its top, because that is the end
 * that is fixed.
 */
export const HANGING_LAMP = {
  id: 'hanging_lamp',
  set: 'table',
  size: [0.46, 1.05, 0.46],
  density: 64,
  tint: 0x141310,
  build() {
    const m = new Mesh('hanging_lamp');
    prism(m, { name: 'rose', r0: 0.075, r1: 0.065, h: 0.035, pos: [0, -0.035, 0], sides: 6, caps: ['ny'] });
    prism(m, { name: 'flex', r0: 0.008, h: 0.68, pos: [0, -0.715, 0], sides: 4, caps: [] });
    prism(m, { name: 'holder', r0: 0.030, r1: 0.036, h: 0.075, pos: [0, -0.790, 0], sides: 6, caps: ['ny'] });
    // Conical shade, mouth down. Both faces are emitted: the inside of a shade
    // over a lit table is the brightest surface in the room.
    prism(m, { name: 'shade', r0: 0.225, r1: 0.075, h: 0.195, pos: [0, -0.985, 0], sides: 10, caps: [] });
    prism(m, {
      name: 'inner', r0: 0.220, r1: 0.072, h: 0.190,
      pos: [0, -0.982, 0], sides: 10, caps: [], invert: true,
    });

    const bulb = new Mesh('bulb');
    plate(bulb, { name: 'bulb', w: 0.16, h: 0.16, pos: [0, -0.965, 0], facing: 'ny' });
    return { mesh: m, extras: [{ name: 'bulb', mesh: bulb, material: glowMat(0xffdba6) }] };
  },
};

export const TABLE_SET = [CARD_TABLE, TABLE_CHAIR, HANGING_LAMP];
