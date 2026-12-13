// What stands outside Port Orin: the trail furniture between the head of
// Harbour Street and the Orin Station.
//
// The observatory used to sit inside the town, at the far end of the seawall,
// which read as an odd thing to have between two shophouses. It is out on the
// heath now, up a dirt trail, and these three props are what makes that
// half-minute of walking read as *leaving* rather than as more street: firs
// closing in on both sides, boulders where the trail bends, and one signpost at
// the point where the asphalt stops.
//
// Scale note, same as the landmarks in street.js: a six-metre tree at the
// project's 64 texels a metre would want a 500-pixel sheet. The fir steps its
// density down and says so here rather than silently.

import * as THREE from 'three';
import { Mesh } from '../mesh.js';
import { box, prism, hull8, place } from '../shapes.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const NO_BOTTOM = ['px', 'nx', 'py', 'pz', 'nz'];

// --- The fir ----------------------------------------------------------------

/**
 * Four stacked six-sided cones on a bare trunk.
 *
 * The tiers deliberately do not line up: each ring `start`s at a different
 * angle, so the facets of one skirt fall over the gaps of the one below and the
 * tree stops reading as a stack of identical hats. Each skirt keeps its `ny`
 * cap, because a fir is one of the few things in the game the player walks
 * directly underneath and an open cone is a hole from there.
 *
 * Each tier gets its own island rather than sharing one: they are different
 * circumferences, and sharing would lay the small ones inside the big one's
 * rectangle, which is a texture two skirts have to agree on and no painter
 * asked for.
 */
export const FIR = {
  id: 'fir',
  set: 'nature',
  size: [2.40, 6.10, 2.40],
  density: 24,
  tint: 0x2f3a2c,
  build() {
    const m = new Mesh('fir');
    prism(m, { name: 'trunk', r0: 0.17, r1: 0.10, h: 2.60, sides: 6, caps: [] });
    const tiers = [
      { r: 1.20, h: 2.30, y: 0.70, start: 0.00 },
      { r: 0.98, h: 2.10, y: 1.85, start: 0.52 },
      { r: 0.74, h: 1.95, y: 3.00, start: 0.26 },
      { r: 0.46, h: 1.70, y: 4.40, start: 0.78 },
    ];
    tiers.forEach((t, i) => {
      prism(m, {
        name: `skirt${i}`, r0: t.r, r1: 0, h: t.h,
        pos: [0, t.y, 0], sides: 6, caps: ['ny'], start: t.start,
      });
    });
    return { mesh: m };
  },
};

// --- Boulder -----------------------------------------------------------------

/**
 * One rock, placed in copies at different rotations and scales.
 *
 * The first version was a single hull with the four top corners pulled in
 * evenly, which is a wedge: it came out of the turntable looking like a
 * concrete anti-tank block. What makes a stone read as a stone at eight corners
 * is that no two of them agree — the top is tilted *and* twisted off the base —
 * and that the second lump sits at an angle the first cannot reach, which is
 * why it is placed through a rotation rather than written out in world corners.
 */
export const BOULDER = {
  id: 'boulder',
  set: 'nature',
  size: [1.60, 0.62, 1.20],
  density: 48,
  tint: 0x413e37,
  build() {
    const m = new Mesh('boulder');
    hull8(m, {
      name: 'rock',
      faces: NO_BOTTOM,
      pts: [
        v(-0.60, 0, -0.38), v(0.52, 0, -0.50), v(0.66, 0, 0.34), v(-0.48, 0, 0.52),
        v(-0.34, 0.44, -0.14), v(0.18, 0.58, -0.30), v(0.46, 0.38, 0.14), v(-0.20, 0.26, 0.30),
      ],
    });
    // A second, smaller stone leaning against it, tipped on two axes so its
    // faces catch a different amount of the sodium light than the first's.
    const lump = new Mesh('lump');
    hull8(lump, {
      name: 'lump',
      faces: NO_BOTTOM,
      pts: [
        v(-0.26, 0, -0.20), v(0.24, 0, -0.26), v(0.30, 0, 0.22), v(-0.22, 0, 0.26),
        v(-0.14, 0.32, -0.10), v(0.16, 0.40, -0.18), v(0.22, 0.24, 0.16), v(-0.10, 0.20, 0.20),
      ],
    });
    place(m, lump, { pos: [-0.56, -0.04, 0.20], rot: [0.14, 0.85, -0.20] });
    return { mesh: m };
  },
};

// --- Trailhead signpost ------------------------------------------------------

/**
 * The last municipal object before the town stops. One post, one arm pointing
 * up the trail and one small plate under it, because on Night 3 the street grid
 * is dead and this is the only thing at the head of the trail with an edge the
 * sky can catch.
 */
export const SIGNPOST = {
  id: 'signpost',
  set: 'nature',
  size: [1.30, 2.30, 0.30],
  density: 64,
  tint: 0x6a5a44,
  build() {
    const m = new Mesh('signpost');
    box(m, { name: 'foot', size: [0.34, 0.16, 0.34], pos: [0, 0, 0], faces: NO_BOTTOM });
    prism(m, { name: 'post', r0: 0.075, r1: 0.062, h: 2.00, pos: [0, 0.16, 0], sides: 6, caps: ['py'] });

    // The arm is a board with one end cut to a point: it is the arrowhead that
    // says which way, and the cheapest possible way to say it.
    hull8(m, {
      name: 'arm',
      faces: NO_BOTTOM,
      pts: [
        v(-0.06, 1.66, -0.035), v(0.86, 1.66, -0.035), v(0.86, 1.66, 0.035), v(-0.06, 1.66, 0.035),
        v(-0.06, 1.94, -0.035), v(0.72, 1.94, -0.035), v(0.72, 1.94, 0.035), v(-0.06, 1.94, 0.035),
      ],
    });
    box(m, { name: 'plate', size: [0.52, 0.20, 0.03], pos: [0.20, 1.30, 0], faces: NO_BOTTOM });
    // A brace under the arm, which is what stops it reading as a floating plank.
    const brace = new Mesh('brace');
    box(brace, { name: 'brace', size: [0.34, 0.05, 0.04], pos: [0, 0, 0], faces: NO_BOTTOM });
    place(m, brace, { pos: [0.16, 1.56, 0], rot: [0, 0, 0.72] });
    return { mesh: m };
  },
};

// --- Guard rail --------------------------------------------------------------

/**
 * 4 m of the low concrete kerbing that ends the built town: two posts and a
 * slack cable between them. Repeated across every mouth where the asphalt runs
 * out, so the edge of the map is a decision somebody made rather than a place
 * the buildings happen to stop.
 *
 * `solid: false` like every other module: the invisible walls behind the town
 * define where the player can walk, and a rail that grew a collider of its own
 * would quietly change that.
 */
export const GUARD_RAIL = {
  id: 'guard_rail',
  set: 'street',
  size: [4.00, 0.78, 0.26],
  density: 48,
  tint: 0x7a7368,
  build() {
    const m = new Mesh('guard_rail');
    box(m, { name: 'kerb', size: [4.00, 0.22, 0.24], pos: [0, 0, 0], faces: NO_BOTTOM });
    for (const x of [-1.80, 0, 1.80]) {
      box(m, { name: 'post', size: [0.14, 0.52, 0.14], pos: [x, 0.22, 0], faces: NO_BOTTOM });
      box(m, { name: 'cap', size: [0.18, 0.05, 0.18], pos: [x, 0.74, 0], faces: NO_BOTTOM });
    }
    // Two sags of cable rather than one straight run: a taut wire between three
    // posts is the one thing a real one never is.
    for (const [x0, x1] of [[-1.80, 0], [0, 1.80]]) {
      hull8(m, {
        name: 'cable',
        faces: ['px', 'nx', 'py', 'ny', 'pz', 'nz'],
        pts: [
          v(x0, 0.58, -0.025), v(x1, 0.58, -0.025), v(x1, 0.58, 0.025), v(x0, 0.58, 0.025),
          v(x0, 0.64, -0.025), v(x1, 0.64, -0.025), v(x1, 0.64, 0.025), v(x0, 0.64, 0.025),
        ],
      });
    }
    return { mesh: m };
  },
};

// --- Promenade bench ---------------------------------------------------------

/** Cast ends, five slats, facing the parapet. The one place in Port Orin
 * somebody once sat down on purpose. */
export const BENCH = {
  id: 'bench',
  set: 'street',
  size: [1.80, 0.86, 0.62],
  density: 64,
  tint: 0x4a453c,
  build() {
    const m = new Mesh('bench');
    // Cast iron ends: a plate with the foot splayed, one island each side.
    for (const x of [-0.76, 0.76]) {
      hull8(m, {
        name: 'end',
        faces: NO_BOTTOM,
        pts: [
          v(x - 0.035, 0, -0.28), v(x + 0.035, 0, -0.28), v(x + 0.035, 0, 0.30), v(x - 0.035, 0, 0.30),
          v(x - 0.035, 0.44, -0.16), v(x + 0.035, 0.44, -0.16), v(x + 0.035, 0.44, 0.28), v(x - 0.035, 0.44, 0.28),
        ],
      });
      // The back rail's upright, raked back over the seat.
      hull8(m, {
        name: 'rake',
        faces: NO_BOTTOM,
        pts: [
          v(x - 0.030, 0.40, -0.20), v(x + 0.030, 0.40, -0.20), v(x + 0.030, 0.40, -0.08), v(x - 0.030, 0.40, -0.08),
          v(x - 0.030, 0.86, -0.30), v(x + 0.030, 0.86, -0.30), v(x + 0.030, 0.86, -0.18), v(x - 0.030, 0.86, -0.18),
        ],
      });
    }
    // Seat slats and two back slats, all one island: they are the same plank.
    for (const z of [-0.10, 0.06, 0.22]) {
      box(m, { name: 'slat', size: [1.66, 0.045, 0.13], pos: [0, 0.42, z], faces: NO_BOTTOM, island: 'bench.slat' });
    }
    for (const [y, z] of [[0.60, -0.235], [0.74, -0.265]]) {
      box(m, { name: 'slat', size: [1.66, 0.13, 0.04], pos: [0, y, z], faces: NO_BOTTOM, island: 'bench.slat' });
    }
    return { mesh: m };
  },
};

export const NATURE_PROPS = [FIR, BOULDER, SIGNPOST];
export const STREET_EXTRAS = [GUARD_RAIL, BENCH];
