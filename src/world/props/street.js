// The night-city street props, plus the two landmarks and the pier hut.
//
// Scale note on the landmarks: everything in the game is unwrapped at 64 texels
// per metre, which is right for objects the player stands next to. The
// observatory has roughly 400 m2 of surface, and 64 texels a metre would want a
// 1300-pixel sheet — an order of magnitude past the 64-128 px this project
// paints at. So the big architecture steps its density down, and says so here
// rather than silently: the station and the chapel are seen from tens of metres
// away down a foggy street, and at that range the texels they lose are texels
// the fog was eating anyway.

import * as THREE from 'three';
import { Mesh } from '../mesh.js';
import { box, taper, prism, plate, frame, hull8, slats, place } from '../shapes.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const SIDES = ['px', 'nx', 'pz', 'nz'];
const NO_BOTTOM = ['px', 'nx', 'py', 'pz', 'nz'];

const glowMat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
const darkMat = (color) => new THREE.MeshBasicMaterial({ color, fog: true });

// --- Street lamp -------------------------------------------------------------

/**
 * The sodium lamp the whole town is lit by on Nights 1 and 2, and which Night 3
 * switches off. `town.js` counts these by name to check the grid is dead, so
 * the light itself stays there and only the post comes from here.
 */
export const STREET_LAMP = {
  id: 'street_lamp',
  set: 'street',
  size: [1.10, 4.50, 0.40],
  density: 48,
  build() {
    const m = new Mesh('street_lamp');
    taper(m, { name: 'base', bottom: [0.28, 0.28], top: [0.19, 0.19], h: 0.34, faces: SIDES });
    prism(m, { name: 'column', r0: 0.085, r1: 0.062, h: 3.80, pos: [0, 0.34, 0], sides: 6, caps: [] });

    // The bracket curves out over the carriageway in two straight runs, which
    // at this budget reads as a curve and costs a quarter of one.
    hull8(m, {
      name: 'bracket',
      faces: ['px', 'nx', 'py', 'ny', 'pz', 'nz'],
      pts: [
        v(-0.05, 4.06, -0.05), v(0.05, 4.06, -0.05), v(0.05, 4.06, 0.05), v(-0.05, 4.06, 0.05),
        v(-0.05, 4.34, 0.34), v(0.05, 4.34, 0.34), v(0.05, 4.34, 0.44), v(-0.05, 4.34, 0.44),
      ],
    });
    hull8(m, {
      name: 'arm',
      faces: ['px', 'nx', 'py', 'ny', 'nz'],
      pts: [
        v(-0.05, 4.30, 0.34), v(0.05, 4.30, 0.34), v(0.05, 4.30, 0.44), v(-0.05, 4.30, 0.44),
        v(-0.05, 4.40, 0.34), v(0.05, 4.40, 0.34), v(0.05, 4.44, 0.86), v(-0.05, 4.44, 0.86),
      ],
    });
    // Cobra head.
    hull8(m, {
      name: 'head',
      faces: ['px', 'nx', 'py', 'pz', 'nz'],
      pts: [
        v(-0.15, 4.20, 0.62), v(0.15, 4.20, 0.62), v(0.13, 4.20, 1.06), v(-0.13, 4.20, 1.06),
        v(-0.17, 4.42, 0.60), v(0.17, 4.42, 0.60), v(0.14, 4.38, 1.06), v(-0.14, 4.38, 1.06),
      ],
    });

    const lens = new Mesh('lens');
    plate(lens, { name: 'lens', w: 0.27, h: 0.42, pos: [0, 4.198, 0.84], facing: 'ny' });
    return { mesh: m, extras: [{ name: 'lamp', mesh: lens, material: glowMat(0xffcb7a) }] };
  },
};

// --- Municipal bin -----------------------------------------------------------

export const TRASH_BIN = {
  id: 'trash_bin',
  set: 'street',
  size: [0.58, 0.92, 0.58],
  density: 64,
  build() {
    const m = new Mesh('trash_bin');
    prism(m, { name: 'body', r0: 0.235, r1: 0.275, h: 0.76, sides: 8, caps: ['ny'] });
    prism(m, { name: 'rim', r0: 0.290, r1: 0.285, h: 0.075, pos: [0, 0.74, 0], sides: 8, caps: [] });
    // Same inner wall as the flat's bin: without it the band above the rubbish
    // faces outward and you see straight through the bin from above.
    prism(m, { name: 'fill', r0: 0.260, h: 0.001, pos: [0, 0.60, 0], sides: 8, caps: ['py'] });
    // Inset, as in the flat's bin: coincident with the outer wall it z-fights.
    prism(m, {
      name: 'liner', r0: 0.258, r1: 0.285, h: 0.215,
      pos: [0, 0.60, 0], sides: 8, caps: [], invert: true,
    });
    // Band round the waist, not a bracket poking out of it: the first version
    // was a 0.58 m bar through the bin and read as a shelf.
    prism(m, { name: 'band', r0: 0.262, r1: 0.266, h: 0.06, pos: [0, 0.42, 0], sides: 8, caps: [] });
    return { mesh: m };
  },
};

// --- Post box ----------------------------------------------------------------

export const MAILBOX = {
  id: 'mailbox',
  set: 'street',
  size: [0.44, 1.28, 0.36],
  density: 64,
  build() {
    const m = new Mesh('mailbox');
    box(m, { name: 'foot', size: [0.30, 0.06, 0.26], pos: [0, 0, 0], faces: NO_BOTTOM });
    prism(m, { name: 'post', r0: 0.055, r1: 0.048, h: 0.62, pos: [0, 0.06, 0], sides: 6, caps: [] });
    box(m, { name: 'body', size: [0.42, 0.46, 0.34], pos: [0, 0.68, 0], faces: SIDES.concat('ny') });
    // Lid sloping back, so rain runs off the way it does on the real thing.
    hull8(m, {
      name: 'lid',
      faces: ['px', 'nx', 'py', 'pz', 'nz'],
      pts: [
        v(-0.22, 1.14, -0.18), v(0.22, 1.14, -0.18), v(0.22, 1.14, 0.18), v(-0.22, 1.14, 0.18),
        v(-0.22, 1.20, -0.18), v(0.22, 1.20, -0.18), v(0.22, 1.28, 0.18), v(-0.22, 1.28, 0.18),
      ],
    });
    box(m, { name: 'slot', size: [0.26, 0.045, 0.02], pos: [0, 0.96, 0.17], faces: NO_BOTTOM });
    return { mesh: m };
  },
};

// --- Telephone kiosk ---------------------------------------------------------

/**
 * Closed, like everything else on this street. The glazing is a dark unlit
 * plate rather than anything transparent: sorting real glass against the fog
 * and the lamps costs more than the kiosk is worth.
 */
export const PHONE_BOOTH = {
  id: 'phone_booth',
  set: 'street',
  size: [0.95, 2.35, 0.95],
  density: 32,
  build() {
    const m = new Mesh('phone_booth');
    box(m, { name: 'base', size: [0.95, 0.10, 0.95], pos: [0, 0, 0], faces: NO_BOTTOM });
    for (const [x, z] of [[-0.43, -0.43], [0.43, -0.43], [-0.43, 0.43], [0.43, 0.43]]) {
      box(m, { name: 'post', size: [0.09, 2.10, 0.09], pos: [x, 0.10, z], faces: SIDES });
    }
    box(m, { name: 'back', size: [0.80, 2.10, 0.05], pos: [0, 0.10, -0.42], faces: NO_BOTTOM });
    box(m, { name: 'roof', size: [1.02, 0.14, 1.02], pos: [0, 2.20, 0], faces: NO_BOTTOM });
    box(m, { name: 'fascia', size: [0.86, 0.22, 0.03], pos: [0, 1.96, 0.44], faces: NO_BOTTOM });
    // The instrument itself, so the kiosk is not an empty cabinet.
    box(m, { name: 'unit', size: [0.26, 0.42, 0.14], pos: [0, 1.10, -0.34], faces: NO_BOTTOM });

    // No glass at all. Nothing in this game has a translucent texture, so a
    // pane is a flat dark plate — it reads as glass only head-on and as a sheet
    // of painted steel from anywhere else, and three of them turned the kiosk
    // into a sealed box you could not see into from the street it stands on.
    // Taking the two sides out and leaving the front was worse than either:
    // the flanks opened up and the entrance stayed shut, so the one face that
    // should read as a way in was the only one blocked.
    //
    // What says "phone booth" is the frame — four posts, the oversailing roof,
    // the fascia with its sign, and the instrument on the back wall, which is
    // now visible from the street for the first time.
    //
    // This cost nothing on the texture. The glass was an *extra*, off the
    // prop's atlas: `pack()` never saw it, so the painted `phone_booth.png`
    // does not move a texel. A pane cut out of the atlas mesh would have repacked the whole sheet.
    return { mesh: m };
  },
};

// --- Boarded shopfront -------------------------------------------------------

export const SHOPFRONT = {
  id: 'shopfront',
  set: 'street',
  size: [3.00, 2.55, 0.30],
  density: 24,
  build() {
    const m = new Mesh('shopfront');
    frame(m, {
      name: 'opening',
      outer: [3.00, 2.40], inner: [2.56, 1.86],
      pos: [0, 1.35, 0.06], facing: 'pz',
      depth: 0.14, innerScale: 1.0, backing: false,
    });
    box(m, { name: 'riser', size: [2.60, 0.42, 0.10], pos: [0, 0, 0.03], faces: NO_BOTTOM });
    // Boards nailed across the window. Four planks, one island between them.
    slats(m, {
      name: 'board', count: 4, size: [2.62, 0.40, 0.035],
      pos: [0, 0.98, 0.10], step: 0.46, faces: ['pz', 'py', 'ny'],
    });
    // One board across the diagonal, which is what says "boarded up in a hurry"
    // rather than "shuttered for the night".
    const brace = new Mesh('brace');
    box(brace, { name: 'brace', size: [3.10, 0.26, 0.03], pos: [0, 0, 0], faces: ['pz', 'py', 'ny'] });
    place(m, brace, { pos: [0, 1.40, 0.14], rot: [0, 0, 0.60] });
    return { mesh: m };
  },
};

// --- Orin Station ------------------------------------------------------------

/**
 * The landmark that closes the street, and the only building in the game the
 * player never goes inside. Its silhouette does all the work, so the dome is
 * two stacked rings rather than a sphere and the shutter slit is a real notch.
 */
export const ORIN_STATION = {
  id: 'orin_station',
  set: 'landmark',
  size: [16.0, 12.2, 12.0],
  density: 8,
  maxAtlas: 512,
  tint: 0x6a6457,
  build() {
    const m = new Mesh('orin_station');

    // Drum, then a dome of three eight-sided rings. Eight sides all the way up
    // rather than a sphere: flat shading would give away a smooth dome as
    // modern the moment the horizon lit it.
    prism(m, { name: 'drum', r0: 3.9, r1: 3.4, h: 9.0, sides: 8, caps: [] });
    prism(m, { name: 'dome', r0: 3.5, r1: 3.1, h: 1.10, pos: [0, 9.0, 0], sides: 8, caps: [] });
    prism(m, { name: 'dome', r0: 3.1, r1: 2.2, h: 1.10, pos: [0, 10.1, 0], sides: 8, caps: [] });
    prism(m, { name: 'crown', r0: 2.2, r1: 0.9, h: 0.95, pos: [0, 11.2, 0], sides: 8, caps: ['py'] });

    // The shutter slit, as two rails with a dark gap between them, laid on the
    // seaward face of the dome. It was first modelled as a box through the
    // dome, which is 7 m long against a 7 m dome and came out the far side —
    // the observatory read as split open rather than closed.
    for (const z of [-1.05, 1.05]) {
      hull8(m, {
        name: 'rail',
        faces: ['px', 'nx', 'py', 'pz', 'nz'],
        pts: [
          v(-3.62, 8.90, z - 0.16), v(-2.90, 8.90, z - 0.16), v(-2.90, 8.90, z + 0.16), v(-3.62, 8.90, z + 0.16),
          v(-3.62, 9.10, z - 0.16), v(-2.90, 9.10, z - 0.16), v(-2.35, 11.90, z + 0.16), v(-3.05, 11.90, z + 0.16),
        ],
      });
    }

    // Service annex, running back along the headland from the drum.
    box(m, { name: 'annex', size: [7.20, 5.00, 11.0], pos: [-5.60, 0, 0], faces: NO_BOTTOM });
    box(m, { name: 'parapet', size: [7.50, 0.55, 11.3], pos: [-5.60, 5.00, 0], faces: NO_BOTTOM });
    box(m, { name: 'door', size: [0.16, 2.30, 1.40], pos: [-9.24, 0, 0], faces: ['nx', 'py'] });
    for (const z of [-3.6, 0, 3.6]) {
      box(m, { name: 'window', size: [0.12, 1.30, 1.00], pos: [-9.26, 2.60, z], faces: ['nx'] });
    }
    for (const z of [-4.4, 4.4]) {
      prism(m, { name: 'mast', r0: 0.18, r1: 0.09, h: 4.20, pos: [-5.60, 5.55, z], sides: 4, caps: [] });
    }
    // Floodlights on the parapet. E-series lines put the observatory's lamps
    // out at the very end, and they have to exist before they can go out.
    for (const z of [-2.6, 2.6]) {
      box(m, { name: 'flood', size: [0.55, 0.42, 0.72], pos: [-8.85, 5.55, z], faces: NO_BOTTOM });
    }

    const slit = new Mesh('slit');
    plate(slit, { name: 'slit', w: 1.90, h: 3.10, pos: [-3.16, 10.35, 0], facing: 'nx' });
    return { mesh: m, extras: [{ name: 'slit', mesh: slit, material: darkMat(0x090908) }] };
  },
};

/**
 * The chapel's front wall, as a ring of four quads round the doorway.
 *
 * `box()` can only give a face or no face, and the chapel needs one with a hole
 * in it: the portal is recessed 45 cm into this wall and the doors are painted
 * on the floor of that recess, so a solid quad here is a wall painted over a
 * door and the portal reads as a flat rectangle of stonework.
 *
 * The quads go into `nave.pz` — the island the single face used to occupy — and
 * are given their UVs in the same metres it was projected into (u east from the
 * west corner, v up from the ground). The island therefore comes out exactly
 * 7.00 x 6.00 m again, which is what keeps the painted atlas valid: `pack()`
 * keys on island ids and sizes and nothing else, so an id or a size moving here
 * would repack the whole sheet and slide the paint off every other face on it.
 */
function frontWall(mesh, { x, y, z, hole }) {
  const quad = (x0, x1, y0, y1) => mesh.face(
    [v(x0, y0, z), v(x1, y0, z), v(x1, y1, z), v(x0, y1, z)],
    { island: 'nave.pz', uv: [[x0 - x[0], y0 - y[0]], [x1 - x[0], y0 - y[0]], [x1 - x[0], y1 - y[0]], [x0 - x[0], y1 - y[0]]] },
  );
  quad(x[0], x[1], y[0], hole.y[0]);            // under the doorway
  quad(x[0], x[1], hole.y[1], y[1]);            // over it, up to the gable
  quad(x[0], hole.x[0], hole.y[0], hole.y[1]);  // west of it
  quad(hole.x[1], x[1], hole.y[0], hole.y[1]);  // east of it
  return mesh;
}

// --- The chapel --------------------------------------------------------------

export const CHAPEL = {
  id: 'chapel',
  set: 'landmark',
  size: [7.60, 12.4, 9.40],
  density: 12,
  maxAtlas: 512,
  tint: 0x36322a,
  build() {
    const m = new Mesh('chapel');
    // No +Z face on the box: the portal below is a 45 cm recess with the doors
    // painted on the floor of it, and a quad across the opening is a wall drawn
    // over a door — the same mistake `town.js` avoids by skipping the wall panel
    // in a street door's own bay. `frontWall` lays that face round the opening.
    box(m, { name: 'nave', size: [7.00, 6.00, 9.00], pos: [0, 0, 0], faces: ['px', 'nx', 'py', 'nz'] });
    frontWall(m, { x: [-3.50, 3.50], y: [0, 6.00], z: 4.50, hole: { x: [-0.80, 0.80], y: [0.40, 3.20] } });
    // Pitched roof as two slopes and two gables, not a cone: a cone on a
    // rectangular nave is the tell that a chapel was made of primitives.
    hull8(m, {
      name: 'roofL',
      faces: ['py', 'ny', 'pz', 'nz'],
      pts: [
        v(-3.60, 6.00, -4.60), v(0, 6.00, -4.60), v(0, 6.00, 4.60), v(-3.60, 6.00, 4.60),
        v(-3.60, 6.00, -4.60), v(0, 8.60, -4.60), v(0, 8.60, 4.60), v(-3.60, 6.00, 4.60),
      ],
    });
    hull8(m, {
      name: 'roofR',
      faces: ['py', 'ny', 'pz', 'nz'],
      pts: [
        v(0, 6.00, -4.60), v(3.60, 6.00, -4.60), v(3.60, 6.00, 4.60), v(0, 6.00, 4.60),
        v(0, 8.60, -4.60), v(3.60, 6.00, -4.60), v(3.60, 6.00, 4.60), v(0, 8.60, 4.60),
      ],
    });
    for (const z of [-4.55, 4.55]) {
      m.face([
        v(-3.50, 6.00, z), v(3.50, 6.00, z), v(0, 8.55, z),
      ], { island: 'chapel.gable', normal: v(0, 0, z > 0 ? 1 : -1) });
    }

    // The belfry, its spire and its two louvres are one assembly and move
    // together. Where it stood, it was wrong in both axes at once and the two
    // faults hid each other:
    //
    //   z 2.40..4.80 put 30 cm of it out through the chapel's OWN FRONT WALL,
    //   which is at 4.50, and 20 cm past the roof's end face at 4.60 — a tower
    //   growing out of the gable above the rose window.
    //
    //   x -3.50 put its west face exactly on the nave's west face, both drawn
    //   and both looking -X, overlapping 0.60 x 2.10 m where the belfry passes
    //   the nave's top at y 6.00. That is 1.26 m2 of textbook z-fight.
    //
    // 3 cm proud of the nave and 5 cm inside the front wall. The louvres keep
    // their own 5 cm of proudness off the belfry's west face.
    box(m, { name: 'belfry', size: [2.40, 5.20, 2.40], pos: [-2.27, 5.40, 3.25], faces: NO_BOTTOM });
    prism(m, { name: 'spire', r0: 1.75, r1: 0, h: 3.80, pos: [-2.27, 10.6, 3.25], sides: 4, caps: [], start: Math.PI / 4 });
    for (const z of [2.70, 3.80]) {
      box(m, { name: 'louvre', size: [0.06, 1.60, 0.80], pos: [-3.49, 7.40, z], faces: ['nx'] });
    }

    frame(m, {
      name: 'portal',
      outer: [2.40, 3.60], inner: [1.60, 2.80],
      pos: [0, 1.80, 4.51], facing: 'pz', depth: 0.45, innerScale: 1.0, backing: true,
    });
    plate(m, { name: 'rose', w: 1.50, h: 1.50, pos: [0, 5.00, 4.52] });
    for (const x of [-2.60, 2.60]) {
      hull8(m, {
        name: 'buttress',
        faces: ['px', 'nx', 'pz', 'py'],
        pts: [
          v(x - 0.35, 0, 4.50), v(x + 0.35, 0, 4.50), v(x + 0.35, 0, 5.30), v(x - 0.35, 0, 5.30),
          v(x - 0.35, 4.60, 4.50), v(x + 0.35, 4.60, 4.50), v(x + 0.35, 3.20, 4.80), v(x - 0.35, 3.20, 4.80),
        ],
      });
    }
    return { mesh: m };
  },
};

// --- The hut on the pier (the Counter's door) --------------------------------

export const PIER_HUT = {
  id: 'pier_hut',
  set: 'landmark',
  size: [3.60, 3.40, 4.20],
  density: 20,
  build() {
    const m = new Mesh('pier_hut');
    box(m, { name: 'body', size: [3.40, 2.55, 4.00], pos: [0, 0, 0], faces: NO_BOTTOM });
    // Shallow mono-pitch, falling toward the sea.
    hull8(m, {
      name: 'roof',
      faces: ['px', 'nx', 'py', 'ny', 'pz', 'nz'],
      pts: [
        v(-1.80, 2.55, -2.15), v(1.80, 2.55, -2.15), v(1.80, 2.15, 2.15), v(-1.80, 2.15, 2.15),
        v(-1.80, 2.70, -2.15), v(1.80, 2.70, -2.15), v(1.80, 2.30, 2.15), v(-1.80, 2.30, 2.15),
      ],
    });
    frame(m, {
      name: 'door', outer: [1.20, 2.20], inner: [0.92, 1.98],
      pos: [0, 1.10, 2.01], facing: 'pz', depth: 0.12, innerScale: 1.0, backing: true,
    });
    box(m, { name: 'window', size: [0.06, 0.70, 0.90], pos: [1.71, 1.50, -0.70], faces: ['px'] });
    box(m, { name: 'vent', size: [0.60, 0.30, 0.06], pos: [-0.90, 2.05, 2.01], faces: NO_BOTTOM });
    return { mesh: m };
  },
};

export const STREET_PROPS = [STREET_LAMP, TRASH_BIN, MAILBOX, PHONE_BOOTH, SHOPFRONT];
export const LANDMARKS = [ORIN_STATION, CHAPEL, PIER_HUT];
