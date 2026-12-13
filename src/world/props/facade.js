// The six facade modules the whole of Port Orin is assembled from, and the
// street furniture that goes with them.
//
// `town.js` builds its blocks procedurally from a fixed seed, and these dress
// it in place of flat boxes and flat window panes. The building shells and
// their colliders do not move: the modules dress the front of a block that is
// already there, and every one of them is `solid: false`. The invisible walls
// behind the facades define the walkable routes, and an awning that grew a
// collider is how a door stops being reachable.
//
// Everything here is a module meant to be repeated, so the islands are laid out
// for tiling by eye: a wall panel's face is one island, a shutter is one island
// shared by both leaves, and the balusters share one.

import * as THREE from 'three';
import { Mesh } from '../mesh.js';
import { box, taper, prism, plate, frame, hull8, place } from '../shapes.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const SIDES = ['px', 'nx', 'pz', 'nz'];
const NO_BOTTOM = ['px', 'nx', 'py', 'pz', 'nz'];
/** Everything but the face pressed against a wall. */
const NO_BACK = ['px', 'nx', 'py', 'ny', 'pz'];

/** Glass and dark openings: unlit, so a shuttered window stays black at noon. */
const darkMat = (color) => new THREE.MeshBasicMaterial({ color, fog: true });
/** A lit pane: unlit AND unfogged, so it carries the length of a street. */
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });

// --- Wall panel ------------------------------------------------------------

/**
 * One storey of sun-bleached plaster, 4 m wide. Applied to the front of a
 * block; the plinth and the cornice are what stop a run of these reading as
 * one long flat box.
 */
export const FACADE_WALL = {
  id: 'facade_wall',
  set: 'facade',
  size: [4.00, 3.00, 0.22],
  density: 24,
  build() {
    const m = new Mesh('facade_wall');
    box(m, { name: 'panel', size: [4.00, 3.00, 0.10], pos: [0, 0, 0], faces: ['pz', 'py', 'ny'] });
    box(m, { name: 'plinth', size: [4.04, 0.42, 0.16], pos: [0, 0, 0.03], faces: ['pz', 'py', 'px', 'nx'] });
    box(m, { name: 'cornice', size: [4.08, 0.16, 0.20], pos: [0, 2.84, 0.05], faces: NO_BOTTOM });
    // A stringcourse at first-floor level: one more horizontal to catch the
    // sodium light, and the cheapest way to break a four-metre blank wall.
    box(m, { name: 'band', size: [4.02, 0.09, 0.13], pos: [0, 2.30, 0.015], faces: NO_BOTTOM });
    return { mesh: m };
  },
};

// --- Shuttered window ------------------------------------------------------

/**
 * N019: "almost every window is shuttered". The shutters are the module's
 * whole job, so they are hung open a few degrees rather than painted shut —
 * a closed shutter and a painted rectangle look the same from the street.
 */
export const FACADE_WINDOW = {
  id: 'facade_window',
  set: 'facade',
  size: [1.44, 1.62, 0.30],
  density: 32,
  build() {
    const m = new Mesh('facade_window');
    frame(m, {
      name: 'reveal',
      outer: [1.32, 1.52], inner: [1.00, 1.24],
      pos: [0, 0.86, 0.05], facing: 'pz',
      depth: 0.16, innerScale: 1.0, backing: false,
    });
    hull8(m, {
      name: 'sill',
      faces: NO_BOTTOM,
      pts: [
        v(-0.72, 0.16, -0.02), v(0.72, 0.16, -0.02), v(0.72, 0.16, 0.16), v(-0.72, 0.16, 0.16),
        v(-0.72, 0.24, -0.02), v(0.72, 0.24, -0.02), v(0.72, 0.20, 0.16), v(-0.72, 0.20, 0.16),
      ],
    });

    // Both leaves share one island: they are the same shutter mirrored, and at
    // 32 texels a metre a second copy would buy nothing but a bigger sheet.
    // `dir` mirrors the leaf about its own hinge — without it the right-hand
    // shutter grew away from the opening and hung out over the street.
    for (const [x, dir, swing] of [[-0.52, 1, 0.34], [0.52, -1, -0.34]]) {
      const leaf = new Mesh('leaf');
      box(leaf, { name: 'shutter', size: [0.48, 1.20, 0.035], pos: [0.25 * dir, 0, 0], faces: NO_BOTTOM });
      box(leaf, { name: 'batten', size: [0.44, 0.07, 0.012], pos: [0.25 * dir, 1.06, 0.023], faces: NO_BOTTOM });
      box(leaf, { name: 'batten', size: [0.44, 0.07, 0.012], pos: [0.25 * dir, 0.08, 0.023], faces: NO_BOTTOM });
      place(m, leaf, { pos: [x, 0.26, 0.07], rot: [0, swing, 0] });
    }

    const glass = new Mesh('glass');
    plate(glass, { name: 'glass', w: 0.98, h: 1.22, pos: [0, 0.86, -0.10] });
    return { mesh: m, extras: [{ name: 'glass', mesh: glass, material: darkMat(0x0d1014) }] };
  },
};

// --- Street door -----------------------------------------------------------

/** The module behind every door in DOORS: Reef St 14, the Archive, the chapel. */
export const FACADE_DOOR = {
  id: 'facade_door',
  set: 'facade',
  size: [1.50, 2.60, 0.40],
  density: 32,
  build() {
    const m = new Mesh('facade_door');
    frame(m, {
      name: 'surround',
      outer: [1.44, 2.46], inner: [1.08, 2.16],
      pos: [0, 1.23, 0.06], facing: 'pz',
      depth: 0.18, innerScale: 1.0, backing: false,
    });
    hull8(m, {
      name: 'step',
      faces: NO_BOTTOM,
      pts: [
        v(-0.78, 0, -0.10), v(0.78, 0, -0.10), v(0.78, 0, 0.30), v(-0.78, 0, 0.30),
        v(-0.78, 0.15, -0.10), v(0.78, 0.15, -0.10), v(0.78, 0.13, 0.30), v(-0.78, 0.13, 0.30),
      ],
    });
    box(m, { name: 'leaf', size: [1.04, 2.10, 0.055], pos: [0, 0.13, -0.06], faces: NO_BOTTOM });
    for (const [y, hh] of [[0.20, 0.72], [1.06, 0.86]]) {
      box(m, { name: 'panel', size: [0.74, hh, 0.016], pos: [0, y, -0.024], faces: NO_BOTTOM });
    }
    const handle = new Mesh('handle');
    prism(handle, { name: 'handle', r0: 0.022, h: 0.16, sides: 4, caps: [] });
    place(m, handle, { pos: [0.40, 1.02, -0.020], rot: [0, 0, 0] });
    // The street number: a plate on the surround, which is how a player finds
    // Reef Street 14 in fog at three in the morning.
    plate(m, { name: 'number', w: 0.22, h: 0.16, pos: [0.60, 2.28, 0.062] });
    return { mesh: m };
  },
};

// --- Awning ----------------------------------------------------------------

export const FACADE_AWNING = {
  id: 'facade_awning',
  set: 'facade',
  size: [2.60, 0.62, 1.05],
  density: 32,
  build() {
    const m = new Mesh('facade_awning');
    // Canopy sloping down and away from the wall.
    hull8(m, {
      name: 'canopy',
      faces: ['px', 'nx', 'py', 'ny', 'pz'],
      pts: [
        v(-1.30, 0.44, 0), v(1.30, 0.44, 0), v(1.30, 0.02, 0.95), v(-1.30, 0.02, 0.95),
        v(-1.30, 0.56, 0), v(1.30, 0.56, 0), v(1.30, 0.14, 0.95), v(-1.30, 0.14, 0.95),
      ],
    });
    box(m, { name: 'valance', size: [2.60, 0.24, 0.035], pos: [0, -0.14, 0.95], faces: NO_BOTTOM });
    for (const x of [-1.18, 1.18]) {
      box(m, { name: 'stay', size: [0.05, 0.05, 0.92], pos: [x, 0.40, 0.48], faces: NO_BOTTOM });
    }
    return { mesh: m };
  },
};

// --- Balcony ---------------------------------------------------------------

/**
 * A solid concrete parapet rather than a run of balusters. Nine balusters is
 * seventy triangles for a shape that reads as a grey band from the street, and
 * a poured parapet is what this coast actually builds.
 */
export const FACADE_BALCONY = {
  id: 'facade_balcony',
  set: 'facade',
  size: [2.40, 1.05, 1.00],
  density: 32,
  build() {
    const m = new Mesh('facade_balcony');
    // The soffit is the face you see from the street: a balcony is one of the
    // few things in the game the player is reliably standing underneath.
    box(m, { name: 'slab', size: [2.40, 0.14, 0.92], pos: [0, 0, 0.46] });
    box(m, { name: 'parapet', size: [2.40, 0.80, 0.09], pos: [0, 0.14, 0.875], faces: NO_BOTTOM });
    for (const x of [-1.155, 1.155]) {
      box(m, { name: 'return', size: [0.09, 0.80, 0.92], pos: [x, 0.14, 0.46], faces: NO_BOTTOM });
    }
    box(m, { name: 'coping', size: [2.44, 0.06, 0.13], pos: [0, 0.94, 0.875], faces: NO_BOTTOM });
    for (const x of [-0.95, 0.95]) {
      hull8(m, {
        name: 'bracket',
        faces: ['px', 'nx', 'pz'],
        pts: [
          v(x - 0.06, -0.34, 0), v(x + 0.06, -0.34, 0), v(x + 0.06, -0.34, 0.06), v(x - 0.06, -0.34, 0.06),
          v(x - 0.06, 0, 0), v(x + 0.06, 0, 0), v(x + 0.06, 0, 0.52), v(x - 0.06, 0, 0.52),
        ],
      });
    }
    return { mesh: m };
  },
};

// --- Projecting sign -------------------------------------------------------

export const FACADE_SIGN = {
  id: 'facade_sign',
  set: 'facade',
  size: [0.42, 0.70, 1.45],
  density: 48,
  build() {
    const m = new Mesh('facade_sign');
    box(m, { name: 'arm', size: [0.06, 0.06, 0.34], pos: [0, 0.58, 0.17], faces: NO_BOTTOM });
    // Board hanging across the street, so it is read side-on while walking.
    box(m, { name: 'board', size: [0.05, 0.56, 1.10], pos: [0, 0.06, 0.86], faces: ['px', 'nx', 'py', 'ny', 'pz', 'nz'] });
    for (const z of [0.40, 1.32]) {
      const stay = new Mesh('stay');
      prism(stay, { name: 'stay', r0: 0.016, h: 0.30, sides: 4, caps: [] });
      place(m, stay, { pos: [0, 0.62, z], rot: [z > 0.86 ? -0.9 : 0.9, 0, 0] });
    }
    return { mesh: m };
  },
};

// --- Door lantern ----------------------------------------------------------

/**
 * The lamp over a keeper's door.
 *
 * There was no fixture here at all until now: `town.js` hung a 20 cm unlit cube
 * in the air 70 cm out from each door and lit a point light beside it, which
 * from the street is a glowing block floating clear of the wall — over the pier
 * hut it sits in the sky above the roof, next to the moon.
 *
 * So the fixture is real and it is screwed to the wall: a strap with two bolt
 * heads, a bracket braced back to it, and a four-pane candle lantern hanging
 * off the end of the arm under a pyramid cap. The wall plane is z = 0 and the
 * strap is buried 3 cm behind it, so the prop cannot show a seam of night
 * between itself and the plaster however far out the wall it lands on is.
 *
 * The panes are an `extra` and not part of the atlas, the way the phone booth's
 * glazing is: they are drawn unlit and unfogged, because they are what finds a
 * door from the far end of Reef Street, where the bulb's own light has been out
 * of range for thirty metres.
 */
export const DOOR_LANTERN = {
  id: 'door_lantern',
  set: 'facade',
  size: [0.20, 0.47, 0.41],
  density: 64,
  // Unpainted so far, and the tint is doing the work a texture would: the
  // default stone grey came out as pale plaster on a fitting that is supposed
  // to be black ironmongery. Dark, but not so dark it stops catching its own
  // bulb — the light is INSIDE this prop, so every face it lights is a face
  // pointing back at it.
  tint: 0x4a443c,
  build() {
    const m = new Mesh('door_lantern');

    // The wall strap. No -Z face: it is inside the plaster.
    box(m, { name: 'strap', size: [0.15, 0.40, 0.07], pos: [0, 0, 0.005], faces: NO_BACK });
    // Two bolt heads, the same square boss twice. Identical translated copies
    // project to identical island coordinates, so the second one is free.
    for (const y of [0.075, 0.325]) {
      const boss = new Mesh('boss');
      prism(boss, { name: 'boss', r0: 0.026, h: 0.018, sides: 4, caps: ['py'] });
      place(m, boss, { pos: [0, y, 0.038], rot: [Math.PI / 2, 0, 0] });
    }

    // The arm, and the brace under it. A scroll is the period shape and costs
    // twenty triangles it cannot pay for at this size; a straight stay reads as
    // wrought iron from the pavement and is four.
    box(m, { name: 'arm', size: [0.038, 0.038, 0.30], pos: [0, 0.352, 0.16], faces: NO_BACK });
    const brace = new Mesh('brace');
    // Four long faces, and both ends left open because both are buried — the
    // low one inside the strap, the high one inside the arm. `SIDES` is the
    // wrong list for a bar built along Z: it keeps the two end caps and drops
    // the top and the bottom, which is the pair you actually see.
    box(brace, { name: 'brace', size: [0.028, 0.028, 0.320], pos: [0, -0.014, 0], faces: ['px', 'nx', 'py', 'ny'] });
    place(m, brace, { pos: [0, 0.234, 0.1325], rot: [-0.888, 0, 0] });
    prism(m, { name: 'hook', r0: 0.011, h: 0.075, pos: [0, 0.295, 0.28], sides: 4, caps: [] });

    // The lantern itself, hanging off the end of the arm.
    taper(m, { name: 'cup', bottom: [0.135, 0.135], top: [0.20, 0.20], h: 0.062, pos: [0, 0, 0.28], faces: SIDES.concat('ny') });
    taper(m, { name: 'drop', bottom: [0.05, 0.05], top: [0.105, 0.105], h: 0.048, pos: [0, -0.048, 0.28], faces: SIDES.concat('ny') });
    // Four corner posts rather than a solid housing: the light has to come out
    // between them, and four thin bars share one island the way the boss does.
    for (const dx of [-0.058, 0.058]) {
      for (const dz of [-0.058, 0.058]) {
        box(m, { name: 'post', size: [0.020, 0.170, 0.020], pos: [dx, 0.062, 0.28 + dz], faces: SIDES });
      }
    }
    box(m, { name: 'eave', size: [0.20, 0.022, 0.20], pos: [0, 0.228, 0.28] });
    taper(m, { name: 'cap', bottom: [0.185, 0.185], top: [0.055, 0.055], h: 0.075, pos: [0, 0.245, 0.28], faces: SIDES.concat('py') });

    // The four panes. Inset far enough that the posts overlap their edges, so
    // there is no hairline of wall showing down a corner of the lantern.
    const glass = new Mesh('glass');
    plate(glass, { name: 'pane', w: 0.10, h: 0.16, pos: [0, 0.147, 0.336], facing: 'pz' });
    plate(glass, { name: 'pane', w: 0.10, h: 0.16, pos: [0, 0.147, 0.224], facing: 'nz' });
    plate(glass, { name: 'pane', w: 0.10, h: 0.16, pos: [0.056, 0.147, 0.28], facing: 'px' });
    plate(glass, { name: 'pane', w: 0.10, h: 0.16, pos: [-0.056, 0.147, 0.28], facing: 'nx' });
    return { mesh: m, extras: [{ name: 'pane', mesh: glass, material: glowMat(0xffb765) }] };
  },
};

// --- Street modules --------------------------------------------------------

/** 4 m of kerb, chamfered along its top street-side edge. Tiled the whole way. */
export const KERB = {
  id: 'kerb',
  set: 'street',
  size: [4.00, 0.16, 0.34],
  density: 32,
  build() {
    const m = new Mesh('kerb');
    hull8(m, {
      name: 'kerb',
      faces: ['px', 'nx', 'py', 'pz', 'nz'],
      pts: [
        v(-2.00, 0, -0.17), v(2.00, 0, -0.17), v(2.00, 0, 0.17), v(-2.00, 0, 0.17),
        v(-2.00, 0.16, -0.17), v(2.00, 0.16, -0.17), v(2.00, 0.16, 0.12), v(-2.00, 0.16, 0.12),
      ],
    });
    // The chamfer as its own strip, so the wear along it can be painted apart
    // from the face — it is the part a kerb actually loses.
    m.face(
      [v(-2.00, 0.16, 0.12), v(2.00, 0.16, 0.12), v(2.00, 0, 0.17), v(-2.00, 0, 0.17)],
      { island: 'kerb.chamfer' },
    );
    return { mesh: m };
  },
};

/** 4 m of the seawall parapet the player leans on to look at the horizon. */
export const SEAWALL = {
  id: 'seawall',
  set: 'street',
  size: [4.00, 1.06, 0.62],
  density: 24,
  build() {
    const m = new Mesh('seawall');
    box(m, { name: 'wall', size: [4.00, 0.96, 0.50], pos: [0, 0, 0], faces: ['px', 'nx', 'pz', 'nz'] });
    box(m, { name: 'coping', size: [4.04, 0.10, 0.62], pos: [0, 0.96, 0], faces: NO_BOTTOM });
    // A cast joint every four metres, which is what makes a 39 m run read as
    // poured sections rather than one extruded box.
    plate(m, { name: 'joint', w: 0.06, h: 0.96, pos: [-1.99, 0.48, 0.251] });
    return { mesh: m };
  },
};

/** 4 m of timber pier, with its piles and rail. The Counter's door is on it. */
export const PIER = {
  id: 'pier',
  set: 'street',
  size: [4.00, 1.30, 3.00],
  density: 24,
  build() {
    const m = new Mesh('pier');
    // The deck overhangs its bearers and the sea is below it, so its underside
    // is visible from the seawall looking along the waterline.
    box(m, { name: 'deck', size: [4.00, 0.12, 3.00], pos: [0, 0, 0] });
    box(m, { name: 'bearer', size: [4.00, 0.16, 0.14], pos: [0, -0.16, 1.30], faces: NO_BOTTOM });
    box(m, { name: 'bearer', size: [4.00, 0.16, 0.14], pos: [0, -0.16, -1.30], faces: NO_BOTTOM });
    for (const x of [-1.70, 1.70]) {
      for (const z of [-1.30, 1.30]) {
        prism(m, { name: 'pile', r0: 0.13, r1: 0.11, h: 1.10, pos: [x, -1.26, z], sides: 4, caps: [] });
      }
    }
    // Rail down the seaward edge only; the landward side runs into the street.
    for (const y of [0.55, 0.92]) {
      box(m, { name: 'rail', size: [4.00, 0.07, 0.06], pos: [0, y, 1.44], faces: NO_BOTTOM });
    }
    for (const x of [-1.80, 0, 1.80]) {
      box(m, { name: 'post', size: [0.09, 1.06, 0.09], pos: [x, 0.12, 1.44], faces: NO_BOTTOM });
    }
    return { mesh: m };
  },
};

export const FACADE_KIT = [
  FACADE_WALL, FACADE_WINDOW, FACADE_DOOR, FACADE_AWNING, FACADE_BALCONY, FACADE_SIGN,
  DOOR_LANTERN,
];

export const STREET_KIT = [KERB, SEAWALL, PIER];
