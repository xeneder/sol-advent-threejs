// Night-time Port Orin, and the heath it stops at.
//
// The town is three streets in a П: Reef Street and Harbour Street running
// north off a bar of seafront, closed at both far ends and open at exactly one
// point — the head of Harbour Street, where the asphalt runs out and a dirt
// trail climbs away to the Orin Station.
//
// It was an L of two legs before this, with the observatory standing at the far
// end of the seawall between two shophouses, which is not where a town puts a
// solar observatory. The station is out on the heath now, up thirty-odd metres
// of trail with firs on both sides, and the last night is a walk out of Port
// Orin rather than a walk along it.
//
// The same geometry serves all three nights; only light, sky and open doors
// change. Every module here is `solid: false` and collision is an explicit
// blocker that defines the walkable routes, and a
// windowsill that grew a collider is how a door stops being reachable.

import * as THREE from 'three';
import { World, mat, unlit, tiled, trigger } from './kit.js';
import { Sky, NIGHT_PRESETS } from './sky.js';
import { buildSea } from './sea.js';
import { PROP_BY_ID } from './props/index.js';
import { placeProp, placeProps } from './props/build.js';
import { loadTexture } from '../render/retro.js';
import { ui } from '../core/lang.js';
import { config } from '../core/config.js';

// Sun-bleached plaster, not night-black paint: the buildings have to hold a
// readable tone under a couple of sodium lamps, so the albedos stay high and
// the darkness comes from the lighting instead.
const C = {
  concrete: 0x7d7668,
  lampGlow: 0xffcb7a,
  litWindow: 0x6b5a33,
};

/** The tileable surfaces the street reads. `tile` is metres per repeat. */
const SURFACE = {
  road: { url: '/assets/surfaces/road_marked.webp', tile: 2.5 },
  plaster: { url: '/assets/surfaces/facade_plaster.webp', tile: 2.0 },
  grass: { url: '/assets/surfaces/grass_dry.webp', tile: 3.0 },
  path: { url: '/assets/surfaces/path_dirt.webp', tile: 2.2 },
  // Flagstones, about three to the tile. 2 m a repeat puts the sheet at 64
  // texels a metre, which is the density every painted prop in the game is at.
  pavement: { url: '/assets/surfaces/pavement.webp', tile: 2.0 },
};

const HALF = Math.PI / 2;

/** Deterministic layout noise, so the street is identical every run. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- The plan ----------------------------------------------------------------
//
// Carriageways. The sea is nailed to z >= 6.5 by sea.js, so the bar of the П is
// the one piece of this that could not move: the seafront stays where it is and
// the two legs run north off it.
const REEF = { x: [-5, 5], z: [-30, 6] };        // west leg
const FRONT = { x: [-5, 30], z: [-5, 6] };       // south bar, along the sea
const HARBOUR = { x: [20, 30], z: [-22, -5] };   // east leg
const SQUARE = { x: [18.6, 31.4], z: [-28, -22] }; // the head of Harbour Street

/** How far a facade module stands proud of the wall panel behind it. */
const PROUD = 0.20;

/**
 * The blocks, as runs of frontage.
 *
 * `cross` is the building line; `normal` points *away* from the street, into
 * the block, which is the sign convention the old greybox used and the one that
 * builds the block across the carriageway if you get it backwards. `len` is a
 * whole number of 4 m panels, and a run has to *end* on the building line it
 * meets, or its last panel stands out past the corner with nothing behind it.
 *
 * `massFrom` and `massTo` move the ends of the *block behind* the frontage,
 * which are not always where the frontage itself starts and stops. Two runs
 * meet at a corner and the building there is one building, so one of them owns
 * the corner box and the other stops at its back. The frontage never moves —
 * only the box behind it does — so the hand-off costs nothing on screen.
 *
 * At the west corner, Reef Street's east block (x 6.4..14.4, running down to
 * z -7.4) and the Esplanade's (z -14.4..-6.4, starting at x 6.4) both put a
 * wall on x = 6.4 for seven metres and fight for every pixel of it. So Reef
 * Street's last block runs on to the Esplanade's building line and backs its
 * first two bays, and the Esplanade's own block starts behind it, at the back
 * of Reef Street's.
 *
 * The east corner is the same hand-off one link further along the chain. The
 * Esplanade's block is the corner building — it is the only mass that can be,
 * Reef Street's having taken the west half of the run — so it goes on to
 * Harbour Street's building line at x 18.6 and backs Harbour Street's last two
 * bays, and Harbour Street's own mass stops at z = -14.4, its back. Harbour
 * Street's frontage still runs the whole way down to z = -6.4.
 *
 * The Esplanade's north side is 12.2 m wide and both legs want 8 m of depth out
 * of it, so the two legs' blocks interpenetrate however this is arranged. That
 * is fine and always was. What is not fine is two masses reaching the same
 * building line, which is 26 m2 of z-fight, or one reaching *past* it, which
 * buries the other run's frontage inside a blank box: `harbW` ran to z -6 and
 * swallowed eight of the Esplanade's twelve metres.
 */
export const RUNS = {
  reefW: { axis: 'z', cross: -6.4, normal: -1, from: -31.4, len: 40 },
  reefE: { axis: 'z', cross: 6.4, normal: 1, from: -31.4, len: 24, massTo: -6.4 },
  frontN: { axis: 'x', cross: -6.4, normal: -1, from: 6.4, len: 12, massFrom: 14.4, massTo: 18.6 },
  harbW: { axis: 'z', cross: 18.6, normal: -1, from: -22.4, len: 16, massTo: -14.4 },
  harbE: { axis: 'z', cross: 31.4, normal: 1, from: -26, len: 36 },
  reefN: { axis: 'x', cross: -31.4, normal: -1, from: -6.4, len: 12 },
};

/**
 * The trail out of town, as a centreline the ribbon and the trees both read.
 *
 * It starts inside the gravel square, so there is no strip of grass between the
 * last paving and the first dirt, and it keeps clear of the east block's
 * invisible wall on its way out: the wall runs the length of Harbour Street and
 * the trail's mouth has to be west of it or the player is pushed off their own
 * path on the way past.
 */
const TRAIL = [
  [28.2, -23.5], [28.6, -28.0], [31.0, -33.0], [34.0, -37.5], [37.5, -42.0],
  [41.0, -46.0], [45.0, -50.0], [49.0, -53.5], [52.0, -56.5],
];
const TRAIL_HALF_WIDTH = 1.5;

/**
 * The fence down both sides of the trail, as an offset from its centreline and
 * an anchor at each end.
 *
 * Without it the heath is open from the moment the paving stops: a walk east
 * off the trail reaches the back of the town's own blocks and a walk west ends
 * up behind the chapel, ten metres off the path, with nothing on the way to
 * say the player has left it. The dirt is 3 m wide, so 2 m puts the rail half a
 * metre clear of it on each side and leaves a 4 m corridor — wide enough that
 * the walk never touches the fence, narrow enough to read as the way out.
 *
 * The ends matter as much as the sides: a fence that stops short is a fence you
 * walk around. Each `head` and `tail` therefore stands *inside* a collider that
 * is already there — the chapel's and the observatory's — so the barrier is
 * continuous from the square to the annex door. The town side starts off the
 * corner of Harbour Street's east block instead, which is the one place the
 * town's own wall stops short of the square.
 */
const TRAIL_FENCE_OFFSET = 2.0;
const TRAIL_FENCE = [
  // The chapel side. Its head is level with the chapel's invisible wall, which
  // runs to x 26.7, and clear of the signpost standing at (26.2, -24.6).
  { offset: -TRAIL_FENCE_OFFSET, head: [26.43, -26.0], tail: [49.4, -56.75] },
  // The town side, off the corner of the east block, whose wall ends at z -26.
  { offset: TRAIL_FENCE_OFFSET, head: [31.4, -24.0], tail: [55.1, -56.75] },
];

/** Where the Orin Station stands, and which way its annex door looks. */
const STATION = { pos: [52, 0, -66], rot: HALF };

/** Where each keeper's door sits, in world space. Shared with the HUD/waypoint. */
export const DOORS = {
  home: { pos: [-6.2, -26], facing: 'east', sign: 'HOME' },
  archive: { pos: [-6.2, -19], facing: 'east', sign: 'ARCHIVE' },
  reef: { pos: [6.2, -13], facing: 'west', sign: '14' },
  seawall: { pos: [0, 12.9], facing: 'north', sign: 'II' },
  chapel: { pos: [22.4, -28.3], facing: 'south', sign: 'CHAPEL' },
  station: { pos: [52, -56.8], facing: 'south', sign: 'ORIN' },
};

/** Which way a door's face looks, as the Y rotation of a prop hung on it. */
const FACING_ROT = { south: 0, east: HALF, north: Math.PI, west: -HALF };

/**
 * Where each door's lantern is screwed to the wall.
 *
 * `wall` is how far the door's own position in DOORS stands in FRONT of the
 * wall face the lantern lands on, which is not one number for the whole town:
 * a street door's position is the facade module's, PROUD of the block behind
 * it; the chapel's is 20 cm off its nave wall; and the station's is already on
 * the annex wall itself. Get it wrong and the fixture floats — which is the bug
 * this replaces, so it is worth spelling out per door rather than deriving.
 *
 * `side` moves the lantern along the wall from the door's centre. It is 0
 * wherever there is room over the head of the door, which is most of them. The
 * station's annex has a window 30 cm above its door and the pier hut's eave is
 * *below* the head of its own, so those two hang beside the opening instead —
 * where a lamp on a lighthouse annex or a fishing hut would actually be.
 */
const DOOR_LANTERNS = {
  home: { wall: PROUD, side: 0, y: 2.54 },
  archive: { wall: PROUD, side: 0, y: 2.54 },
  reef: { wall: PROUD, side: 0, y: 2.54 },
  // The hut's front wall is at z 13.0 and the door slab stands at 12.9.
  seawall: { wall: 0.10, side: 1.02, y: 1.72 },
  // Over the portal and under the rose window, which starts at 4.25. The 0.20
  // is the same number as PROUD and not the same fact: the chapel is one box
  // with its front wall at z -28.50 and its door slab set 20 cm off it.
  chapel: { wall: 0.20, side: 0, y: 3.72 },
  // Beside the annex door: the middle window's sill is at 2.60 and the door's
  // head at 2.30, and nothing fits in the 30 cm between them.
  station: { wall: 0, side: 1.05, y: 2.05 },
};

/** Where the lit panes sit inside `door_lantern`, so the bulb can go there. */
const LANTERN_GLASS = { y: 0.147, z: 0.28 };

/** The doors that carry a lantern, in the order they are placed. */
export const DOOR_LANTERN_KEYS = Object.keys(DOOR_LANTERNS);

/**
 * Where one door's lantern hangs, in world space.
 *
 * Pure: it reads only its own constants, so it is safe to call from anywhere.
 * `mount` must sit on a wall.
 */
export function doorLantern(key) {
  const spec = DOORS[key];
  const mount = DOOR_LANTERNS[key];
  const rot = FACING_ROT[spec.facing];
  // The lantern's own axes in world space: +Z out of the wall, +X along it.
  const out = [Math.sin(rot), Math.cos(rot)];
  const along = [Math.cos(rot), -Math.sin(rot)];
  const at = (o, a) => [
    spec.pos[0] + out[0] * o + along[0] * a,
    spec.pos[1] + out[1] * o + along[1] * a,
  ];
  const [mx, mz] = at(-mount.wall, mount.side);
  // The bulb sits inside the four panes rather than in front of the door, so
  // the fixture's own cap and cup catch the light they are casting.
  const [gx, gz] = at(LANTERN_GLASS.z - mount.wall, mount.side);
  return {
    mount: [mx, mount.y, mz],
    glass: [gx, mount.y + LANTERN_GLASS.y, gz],
    out,
    rot,
  };
}

/**
 * The objective arrow, and where it hangs over each door.
 *
 * One arrow exists, it moves, and it is over whichever door `game` says the
 * night is asking for. Port Orin is three streets of identical shuttered
 * frontage in the fog and the only thing that ever said which of them mattered
 * was the prompt on the reticle, which you have to be standing at the door to
 * read.
 *
 * `y` is the height of the arrow's **tip** and `out` how far it floats in front
 * of the door's own position, along the wall's normal. Both are per door for
 * the same reason `DOOR_LANTERNS` is: the six doors are in four different
 * buildings and there is no one number. The tip clears the lantern's cap at
 * every one of them — the fixture is 0.32 m above its own mount — and `out`
 * clears the deepest thing on the wall, which is the chapel's rose window and
 * the station's parapet. It is also what keeps the billboard from cutting into
 * the plaster as it turns: it swings about its own centre, so anything under
 * half its width is a corner buried in the wall.
 */
const DOOR_MARKS = {
  home: { y: 3.30, out: 1.15 },
  archive: { y: 3.30, out: 1.15 },
  reef: { y: 3.30, out: 1.15 },
  // Over the hut's roof, which falls from 2.55 to 2.15 toward the sea.
  seawall: { y: 3.05, out: 1.15 },
  // Above the portal and the lantern over it, in front of the rose window
  // rather than beside it: there is nothing else over a chapel door.
  chapel: { y: 4.35, out: 1.60 },
  // The annex, between the head of the middle window (3.90) and the parapet.
  station: { y: 4.20, out: 1.60 },
};

/**
 * The arrow's own size, in metres, and where its point is inside its texture.
 *
 * The master carries 14 px of margin all round so the halo has room to fade,
 * so the point is not at the bottom edge of the quad: `tip` is the gap under
 * it. The geometry is shifted by that much, which puts the pivot ON the point
 * — the arrow then grows upward out of the spot it is indicating instead of
 * sliding off it every time the distance scale changes.
 */
const MARK = { w: 0.45, h: 0.60, tip: 0.068, near: 11, maxScale: 2.2 };

/**
 * Where one door's arrow hangs, in world space. Pure, and the same shape as
 * `doorLantern` above, for the same reason.
 */
export function doorMark(key) {
  const spec = DOORS[key];
  const mark = DOOR_MARKS[key];
  const rot = FACING_ROT[spec.facing];
  const out = [Math.sin(rot), Math.cos(rot)];
  return {
    tip: [spec.pos[0] + out[0] * mark.out, mark.y, spec.pos[1] + out[1] * mark.out],
    out,
  };
}

/** Which run each street door is punched into, and where along it. */
const DOOR_BAYS = [
  { key: 'home', run: 'reefW', t: -26 },
  { key: 'archive', run: 'reefW', t: -19 },
  { key: 'reef', run: 'reefE', t: -13 },
];

// A surface loaded once per URL, so the trail ribbon and the grass share one
// upload with anything else that reads them.
const sheets = new Map();
function surface(url) {
  let tex = sheets.get(url);
  if (!tex) { tex = loadTexture(url, { repeat: [1, 1] }); sheets.set(url, tex); }
  return tex;
}

/**
 * A flat ribbon through a run of points, UV'd in metres.
 *
 * The trail bends four times on its way to the observatory, and a bent road
 * cannot be a box: `tiled()` works off a face's two dimensions and there is no
 * one direction to measure. This lays a quad strip instead and writes the UVs
 * itself — u across the width, v the distance walked — so the dirt tiles along
 * the trail however it turns.
 */
function ribbon(points, halfWidth, tile, y) {
  const pos = [];
  const uv = [];
  const idx = [];
  let run = 0;

  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    // Left of travel, in XZ.
    const nx = -dz, nz = dx;
    if (i > 0) run += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);

    pos.push(
      points[i][0] - nx * halfWidth, y, points[i][1] - nz * halfWidth,
      points[i][0] + nx * halfWidth, y, points[i][1] + nz * halfWidth,
    );
    uv.push(0, run / tile, (halfWidth * 2) / tile, run / tile);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * A path moved sideways, mitred at the bends.
 *
 * The same normal `ribbon()` lays the dirt with — taken from the neighbours
 * rather than from one segment — so the fence stays parallel to the trail
 * through a bend instead of stepping at it.
 */
function offsetPath(points, offset) {
  return points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    return [p[0] + (-dz / len) * offset, p[1] + (dx / len) * offset];
  });
}

/**
 * A path resampled to evenly spaced points, `step` apart or as near as divides
 * it. The step is stretched to fit rather than left to fall short, so a run
 * laid on these points spans the whole path: the fence has to *reach* the
 * colliders it is anchored in, and a leftover half-module at the end is the gap
 * a player walks through.
 */
function samplePath(points, step) {
  const legs = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    if (len < 1e-6) continue;
    legs.push({ at: total, len, a: points[i - 1], b: points[i] });
    total += len;
  }
  if (!legs.length) return [...points];
  const n = Math.max(1, Math.round(total / step));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * total;
    const leg = legs.find((l) => s <= l.at + l.len) ?? legs[legs.length - 1];
    const t = Math.min(1, (s - leg.at) / leg.len);
    out.push([leg.a[0] + (leg.b[0] - leg.a[0]) * t, leg.a[1] + (leg.b[1] - leg.a[1]) * t]);
  }
  return out;
}

/** Distance from a point to the trail's centreline, for keeping trees off it. */
function distanceToTrail(x, z) {
  let best = Infinity;
  for (let i = 1; i < TRAIL.length; i++) {
    const [ax, az] = TRAIL[i - 1];
    const [bx, bz] = TRAIL[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

/**
 * @param {object} game
 * @param {object} [opts]
 * @param {string|number} [opts.preset]  key into NIGHT_PRESETS; defaults to the
 *   segment's own night. The DRAW ending passes 'draw', which is the same street
 *   with the lamps dead and the white band gone.
 */
export function buildTown(game, { preset: presetKey = null } = {}) {
  // Port Orin is walked end to end three times; the apartment pace would make
  // the street feel like wading.
  const w = new World({
    name: 'town',
    floorY: 0,
    pace: { walk: config.outdoorWalkSpeed, run: config.outdoorRunSpeed },
  });
  const nightIndex = presetKey ?? game.state.info.night ?? 1;
  const preset = NIGHT_PRESETS[nightIndex] ?? NIGHT_PRESETS[1];
  const lampsOn = preset.lamps;

  const sky = new Sky();
  sky.set(preset);
  w.add(sky.mesh);
  w.sky = sky;

  w.scene.fog = new THREE.FogExp2(preset.fog, preset.fogDensity);

  const rand = rng(29061968);
  const prop = (id) => PROP_BY_ID.get(id);

  // --- Ground --------------------------------------------------------------
  //
  // Everything walkable has its top at y = 0, because the controller pins the
  // player to a single floor height and a raised pavement would sink them into
  // it. The kerb is the one exception: it is laid 10 cm low so 6 cm of it
  // stands proud, which is enough to read as a kerb and too little to notice
  // walking over.
  const slab = (size, pos, material, rot = 0) =>
    w.box(size, pos, material, { solid: false, rot });

  // The heath the town sits on. It stops short of the sea, so the water is
  // never seen through it; the 2 cm it sits below the asphalt is what keeps the
  // two from fighting for pixels where they meet.
  slab([140, 0.2, 116], [35, -0.22, -52], tiled(SURFACE.grass.url, [140, 116], SURFACE.grass.tile));

  // Carriageways. The east-west bar is authored along Z and turned, so the
  // road tile's painted line runs *down* the street rather than across it.
  const road = (uMetres, vMetres) => tiled(SURFACE.road.url, [uMetres, vMetres], SURFACE.road.tile);
  const reefLen = REEF.z[1] - REEF.z[0];
  const harbLen = HARBOUR.z[1] - HARBOUR.z[0];
  // One slab has to own the crossing. Reef Street runs on through the seafront
  // to the pier, so it is the one that does, and the Esplanade's asphalt starts
  // at Reef Street's east kerb. Paved to its full carriageway instead, the two
  // share 10 x 11 m of one plane: the winner is settled per pixel, and because
  // the seafront's tile is turned a quarter, the painted line changes direction
  // along a boundary that sweeps across the junction as the player walks.
  const frontX0 = REEF.x[1];
  const frontLen = FRONT.x[1] - frontX0;
  slab([10, 0.2, reefLen], [0, -0.2, (REEF.z[0] + REEF.z[1]) / 2], road(10, reefLen));
  slab([11, 0.2, frontLen], [(frontX0 + FRONT.x[1]) / 2, -0.2, 0.5], road(11, frontLen), HALF);
  slab([10, 0.2, harbLen], [25, -0.2, (HARBOUR.z[0] + HARBOUR.z[1]) / 2], road(10, harbLen));

  // Pavements, and the gravel apron at the head of Harbour Street where the
  // town stops paving and starts being a place people leave from.
  const paveSlab = (x0, x1, z0, z1) =>
    slab([x1 - x0, 0.2, z1 - z0], [(x0 + x1) / 2, -0.2, (z0 + z1) / 2],
      tiled(SURFACE.pavement.url, [x1 - x0, z1 - z0], SURFACE.pavement.tile));

  // The two street pavements stop where the promenade starts rather than
  // running on through it: laid to 7.4 they lapped its corners, and two slabs
  // of pavement at one height are two slabs fighting for the same pixels.
  paveSlab(-6.4, -5, -30, 6);                         // Reef, west
  paveSlab(5, 6.4, -30, -5);                          // Reef, east
  paveSlab(-6.4, 6.4, -31.4, -30);                    // the closed north end
  paveSlab(6.4, 18.6, -6.4, -5);                      // the Esplanade, north
  paveSlab(18.6, 20, -22, -5);                        // Harbour, west
  paveSlab(30, 31.4, -22, 6);                         // Harbour, east
  // The promenade, with the pier's mouth cut out of it. The deck's top is at
  // y = 0 like every other walkable surface, so paving under it is that same
  // fight again. The half metre in front of the first plank stays paved full
  // width, or the gap between the carriageway and the deck is a hole.
  paveSlab(-6.4, 31.4, 6, 6.5);
  paveSlab(-6.4, -3, 6.5, 7.7);
  paveSlab(3, 31.4, 6.5, 7.7);
  slab([SQUARE.x[1] - SQUARE.x[0], 0.2, SQUARE.z[1] - SQUARE.z[0]],
    [(SQUARE.x[0] + SQUARE.x[1]) / 2, -0.2, (SQUARE.z[0] + SQUARE.z[1]) / 2],
    tiled(SURFACE.path.url, [SQUARE.x[1] - SQUARE.x[0], SQUARE.z[1] - SQUARE.z[0]], SURFACE.path.tile));

  // The trail. It sits a centimetre over the grass rather than in it, because
  // two coplanar surfaces are two surfaces fighting for every pixel.
  const trail = new THREE.Mesh(
    ribbon(TRAIL, TRAIL_HALF_WIDTH, SURFACE.path.tile, -0.01),
    mat(0xffffff, { map: surface(SURFACE.path.url) }),
  );
  trail.name = 'trail';
  w.add(trail);

  // --- Sea and seafront ----------------------------------------------------
  // A swell that reflects the sky rather than a flat unlit plate. It shares the
  // sky's uniform objects, so raising the band mid-Night-2 raises the horizon
  // with it. See sea.js.
  w.add(buildSea(sky, preset));

  // The parapet, in 4 m cast sections, with the mouth of Reef Street left open
  // for the pier. The joint plate on the module's own +Z face is the side that
  // has to look at the town.
  //
  // The run stops at 33.1 rather than the 41.1 it used to reach. The paving
  // ends at 31.4 and Harbour Street's east block owns the frontage from there
  // to 39.4, so the last two sections were one module buried inside a building
  // and one standing in open water east of it. The one that is left overlaps
  // the block by 1.7 m, which is what makes the wall end *at* the corner
  // rather than short of it.
  const parapets = [];
  for (let x = -4.9; x < 34; x += 4) {
    if (x > -3 && x < 6) continue;                    // the pier's mouth
    parapets.push({ pos: [x, 0, 7.5], rot: Math.PI });
  }
  placeProps(w, prop('seawall'), parapets, { name: 'seawall.run' });
  w.blocker([3.4, 3, 0.8], [-4.7, 0, 7.5]);
  w.blocker([28.4, 3, 0.8], [17.2, 0, 7.5]);

  // --- The bank the town stands on -----------------------------------------
  //
  // Every walkable surface in Port Orin is a 20 cm slab with its top at y = 0
  // and nothing under it, and the water is a sheet at y = -1.6. So the coast
  // was a floating rim: from the pier, and from anywhere out on the water, the
  // land ended in a bright line with a metre and a half of open sky under it.
  //
  // What stood in for a bank was one box — 3.3 m tall at x 6..40 and a second
  // at the pier — and it was wrong in three ways at once. `World.box` takes the
  // BOTTOM of a box in Y, and it was handed -1.65 as though that were the
  // centre, so its top came out at +1.65 and it stood 1.65 m proud of the
  // promenade: a wall of paving slabs with the parapet sunk into it to the
  // waist. It reached from z 7.4 to 8.8, out past the coping at 7.81, which is
  // what put it *through* the parapet rather than under it. And it covered
  // x 6..40 of a coast that runs from -35 to 105, so most of the shore had
  // nothing under it at all.
  //
  // Two shapes replace it, because the coast is two things. Inside the town the
  // edge is built, so the bank is a quay: its face 2 cm behind whatever stands
  // on the edge, its top 2 cm under the slab above it, both offsets there so no
  // two surfaces end up on one plane looking the same way. Outside it the edge
  // is not built, so the bank is a berm — the ground carried on past the grass
  // to the waterline and then dropped, which is also what puts the boulders
  // along the shore on something.
  //
  // All of them run down to -4: the water is at -1.6 and the swell moves, and a
  // bank that stops at the still level is a bank with a trough under it.
  const SHORE_BOTTOM = -4.0;
  const bank = (x0, x1, back, face, top, sheet) => w.box(
    [x1 - x0, top - SHORE_BOTTOM, face - back],
    [(x0 + x1) / 2, SHORE_BOTTOM, (back + face) / 2],
    // The face is the +Z one, whose UVs run along X and up Y, so the tiling is
    // the wall's width by its height — not by its depth, which is what the box
    // this replaces was handed and why its slabs came out stretched.
    tiled(SURFACE[sheet].url, [x1 - x0, top - SHORE_BOTTOM], SURFACE[sheet].tile),
    { solid: false, name: 'shore' },
  );
  const quay = (x0, x1, edge, back, top) => bank(x0, x1, back, edge - 0.02, top, 'pavement');

  // The promenade, the pier's mouth included: the deck's underside is at -0.12
  // and the quay's top at -0.02, so the 88 cm of it that reaches out under the
  // planking is inside the deck rather than through it.
  quay(-6.4, 31.4, 7.7, 6.98, -0.02);
  // The two blocks that stand out past the promenade and used to stand out
  // over the water with it: Reef Street's west block reaches z 8.6 and Harbour
  // Street's east block reaches 10.0, both a good way seaward of the paving.
  // Their tops are the blocks' own undersides at y = 0 rather than 2 cm under
  // them: 2 cm under is where the heath's own surface is, and a foundation
  // sharing that plane with the grass it runs into is 3.2 m² of z-fight apiece.
  quay(-14.4, -6.4, 8.9, 5.9, 0);
  quay(31.4, 39.4, 10.3, 5.9, 0);

  // The heath either side of the town. The strand runs a metre out past the
  // grass, which does two things: the water starts at 6.5 and is now behind the
  // bank's face rather than half a metre short of it (NEAR_Z in sea.js), and
  // the boulders scattered along this edge at z 6.4..7.0 have something to
  // stand on. They used to hang over open water 1.5 m above it.
  bank(-35, -14.4, 6.0, 7.0, -0.02, 'path');
  bank(39.4, 105, 6.0, 7.0, -0.02, 'path');

  // The pier, straight out from the foot of Reef Street, because that is where
  // a port town puts one. Two rows of deck so the rail lands on both outer
  // edges — the module carries it on one side only, for a pier that runs along
  // the shore rather than off it.
  const deck = [];
  for (const z of [8.5, 12.5, 16.5]) {
    deck.push({ pos: [-1.5, -0.12, z], rot: -HALF });
    deck.push({ pos: [1.5, -0.12, z], rot: HALF });
  }
  placeProps(w, prop('pier'), deck, { name: 'pier.run' });
  placeProp(w, prop('pier_hut'), { pos: [0, 0, 15], rot: Math.PI, name: 'pier-hut' });
  w.blocker([0.6, 3, 13], [-3.1, 0, 12.5]);
  w.blocker([0.6, 3, 13], [3.1, 0, 12.5]);
  w.blocker([7, 3, 0.6], [0, 0, 18.8]);
  w.blocker([4.2, 4, 4.6], [0, 0, 15]);               // the hut itself

  // --- Blocks --------------------------------------------------------------
  //
  // Each run is cut into blocks of two or three 4 m bays, and each bay is a
  // stack of wall panels with a window, a shopfront or a door hung on the
  // front of it. The modules stand PROUD of the panel because the panel's face
  // is solid: a window whose glass sits behind that face is a window you cannot
  // see, and the sheet is painted, so the fix is where the module is put rather
  // than what it is.
  const walls = [];
  const windows = [];
  const doors = [];
  const shopfronts = [];
  const awnings = [];
  const balconies = [];
  const signs = [];
  const litPanes = [];

  /** Turns a position along a run into a module placement. */
  const moduleAt = (run, t, y, out = 0) => {
    const face = -run.normal;                          // toward the street
    return run.axis === 'z'
      ? { pos: [run.cross + face * out, y, t], rot: face > 0 ? HALF : -HALF }
      : { pos: [t, y, run.cross + face * out], rot: face > 0 ? 0 : Math.PI };
  };

  const plaster = (uMetres, vMetres) =>
    tiled(SURFACE.plaster.url, [uMetres, vMetres], SURFACE.plaster.tile);

  for (const [id, run] of Object.entries(RUNS)) {
    const bays = run.len / 4;
    const reserved = DOOR_BAYS.filter((d) => d.run === id).map((d) => d.t);

    let bay = 0;
    while (bay < bays) {
      const wide = Math.min(bays - bay, bays - bay === 3 || rand() < 0.5 ? 3 : 2);
      const storeys = 2 + (rand() < 0.5 ? 1 : 0) + (rand() < 0.18 ? 1 : 0);
      const height = storeys * 3 + 0.6;
      const width = wide * 4;
      const depth = 8;
      const t0 = run.from + bay * 4;

      // The mass. Its street face is exactly on the building line, so the
      // panels hung on it and the invisible wall behind it both have one number
      // to agree with.
      // Its *ends* are the run's, except where `massFrom` or `massTo` hand the
      // corner to the neighbouring run — see RUNS.
      const m0 = Math.max(t0, run.massFrom ?? -Infinity);
      // `massTo` is the far end of the run's whole mass, not just its last
      // block's. Only the last block may be *extended* by it, on to a
      // neighbour's building line; every block is cut short by it, so a run
      // that hands its corner away cannot reach past the block that took it
      // however the seed happens to divide it into blocks.
      const m1 = bay + wide >= bays
        ? run.massTo ?? t0 + width
        : Math.min(t0 + width, run.massTo ?? Infinity);
      const off = run.cross + (run.normal * depth) / 2;
      if (m1 - m0 > 0.01) {
        const span = m1 - m0;
        const mid = (m0 + m1) / 2;
        const size = run.axis === 'z' ? [depth, height, span] : [span, height, depth];
        const pos = run.axis === 'z' ? [off, 0, mid] : [mid, 0, off];
        w.box(size, pos, plaster(span, height), { solid: false, name: 'block' });
      }

      for (let b = 0; b < wide; b++) {
        const t = t0 + b * 4 + 2;
        const isDoor = reserved.some((r) => Math.abs(r - t) < 2);

        for (let s = 0; s < storeys; s++) {
          const y = s * 3;
          // The door's own bay skips its panel: the panel's face would be
          // drawn straight over the doorway, and one break in the plinth reads
          // as a recess where a plastered-over door does not read at all.
          if (!(isDoor && s === 0)) walls.push(moduleAt(run, t, y));
          if (s === 0) continue;

          for (const dx of [-1.05, 1.05]) {
            const at = moduleAt(run, t + dx, y + 0.55, PROUD);
            windows.push(at);
            if (rand() < preset.windowsLit) litPanes.push({ run, t: t + dx, y: y + 1.41 });
          }
          if (s === 1 && rand() < 0.20) balconies.push(moduleAt(run, t, y + 0.45));
        }

        if (isDoor) continue;
        if (rand() < 0.42) {
          shopfronts.push(moduleAt(run, t, 0, PROUD));
          if (rand() < 0.55) awnings.push(moduleAt(run, t, 2.55));
          if (rand() < 0.35) signs.push(moduleAt(run, t + 1.4, 2.70));
        } else {
          for (const dx of [-1.05, 1.05]) {
            windows.push(moduleAt(run, t + dx, 0.55, PROUD));
          }
        }
      }
      bay += wide;
    }
  }

  for (const bay of DOOR_BAYS) doors.push(moduleAt(RUNS[bay.run], bay.t, 0, PROUD));

  placeProps(w, prop('facade_wall'), walls, { name: 'facade.walls' });
  placeProps(w, prop('facade_window'), windows, { name: 'facade.windows' });
  placeProps(w, prop('facade_door'), doors, { name: 'facade.doors' });
  placeProps(w, prop('shopfront'), shopfronts, { name: 'facade.shopfronts' });
  placeProps(w, prop('facade_awning'), awnings, { name: 'facade.awnings' });
  placeProps(w, prop('facade_balcony'), balconies, { name: 'facade.balconies' });
  placeProps(w, prop('facade_sign'), signs, { name: 'facade.signs' });

  // N019: "almost every window is shuttered", and the few that are not are
  // counted by name when the town goes dark, so they stay individual meshes
  // parented straight to the scene.
  for (const pane of litPanes) {
    const at = moduleAt(pane.run, pane.t, pane.y, PROUD + 0.02);
    const size = pane.run.axis === 'z' ? [0.06, 1.22, 0.98] : [0.98, 1.22, 0.06];
    const glow = w.box(size, [at.pos[0], at.pos[1] - 0.61, at.pos[2]],
      unlit(C.litWindow), { solid: false });
    glow.name = 'lit-window';
  }

  // --- Kerbs ---------------------------------------------------------------
  // The chamfered edge is the module's +Z face, so it points the way the
  // facade modules do: at the carriageway.
  const kerbs = [];
  const kerbRun = (from, to, fixed, axis, face) => {
    for (let t = from + 2; t <= to - 2 + 1e-6; t += 4) {
      kerbs.push(axis === 'z'
        ? { pos: [fixed, -0.10, t], rot: face > 0 ? HALF : -HALF }
        : { pos: [t, -0.10, fixed], rot: face > 0 ? 0 : Math.PI });
    }
  };
  kerbRun(-30, 6, -5, 'z', 1);
  kerbRun(-30, -6, 5, 'z', -1);
  kerbRun(6.4, 18.6, -5, 'x', 1);
  kerbRun(-6.4, 30, 6, 'x', -1);
  kerbRun(-22, -6, 20, 'z', 1);
  kerbRun(-22, 6, 30, 'z', -1);
  placeProps(w, prop('kerb'), kerbs, { name: 'kerb.run' });

  // --- Lights that follow the player ---------------------------------------
  //
  // three puts every light in the scene into the shader's uniform arrays and
  // loops over all of them for every fragment, whether or not that fragment is
  // anywhere near one. Seventeen lamp posts, six door bulbs and two floodlights
  // is twenty-five iterations per pixel of a street where three of them reach,
  // and under the software renderer that *is* the frame: switching them all off
  // takes the town from 4 fps to 17. The greybox town had twenty-two and ran at
  // 5, so this was here before the third street was.
  //
  // The fix is a pool. A handful of real lights follow the camera and take the
  // colour, power and range of whichever fixture is nearest, and a fixture is
  // only ever dropped once the camera is past its own cutoff distance — where
  // three's attenuation had already taken it to nothing, so the swap cannot be
  // seen. The pool's *size* never changes, which matters more than it looks:
  // three keys its compiled programs on the light count, and a pool that grew
  // and shrank would rebuild every material in the scene each time the player
  // walked past a lamp post.
  const rigs = [];

  /**
   * @param {object[]} sources  `{ pos: Vector3, colour, power, range }`
   * @param {number} slots      how many of them may be lit at once
   */
  function lightRig(sources, slots, name) {
    if (!sources.length) return null;
    const pool = [];
    for (let i = 0; i < Math.min(slots, sources.length); i++) {
      const light = new THREE.PointLight(0xffffff, 0, 1, 2);
      light.name = name;
      light.userData.source = -1;
      w.add(light);
      pool.push(light);
    }
    const rig = { pool, sources };
    rigs.push(rig);
    return rig;
  }

  const $eye = new THREE.Vector3();
  function retargetLights(camera) {
    camera.getWorldPosition($eye);
    for (const { pool, sources } of rigs) {
      const held = new Set();
      for (const light of pool) {
        const i = light.userData.source;
        // Still in reach? Keep it. Out of reach means out of range means it was
        // contributing nothing, so letting it go cannot be seen.
        if (i >= 0 && sources[i].pos.distanceTo($eye) < sources[i].range) held.add(i);
        else light.userData.source = -1;
      }
      for (const light of pool) {
        if (light.userData.source >= 0) continue;
        let best = -1;
        let bestD = Infinity;
        for (let i = 0; i < sources.length; i++) {
          if (held.has(i)) continue;
          const d = sources[i].pos.distanceTo($eye);
          if (d < sources[i].range && d < bestD) { bestD = d; best = i; }
        }
        if (best < 0) { light.intensity = 0; continue; }
        const src = sources[best];
        light.position.copy(src.pos);
        light.color.setHex(src.colour);
        light.intensity = src.power;
        light.distance = src.range;
        light.userData.source = best;
        held.add(best);
      }
    }
  }

  /** Everything small enough to be pooled together: door bulbs, floodlights. */
  const bulbs = [];

  // --- Street furniture ----------------------------------------------------
  const lamps = [
    [-5.7, -24, HALF], [-5.7, -16, HALF], [-5.7, -8, HALF], [-5.7, 0, HALF],
    [5.7, -28, -HALF], [5.7, -18, -HALF], [5.7, -12, -HALF],
    [10, -5.7, 0], [16, -5.7, 0],
    [-2, 6.7, Math.PI], [8, 6.7, Math.PI], [18, 6.7, Math.PI], [26, 6.7, Math.PI],
    [19.3, -20, HALF], [19.3, -12, HALF],
    [30.7, -20, -HALF], [30.7, -12, -HALF], [30.7, -4, -HALF],
  ];
  const lampRun = placeProps(w, prop('street_lamp'),
    lamps.map(([x, z, rot]) => ({ pos: [x, 0, z], rot })), { name: 'lamp.run' });
  // Night 3 kills the grid: "the town is darker because the lamps are off".
  // The lens is part of the prop and has to go out with the light.
  if (lampRun.userData.parts?.lamp) lampRun.userData.parts.lamp.visible = lampsOn;
  if (lampsOn) {
    // Named so the street grid can be told apart from the bulbs over the doors,
    // which stay lit on every night including the DRAW. The grid is the rig,
    // so a night with the lamps off builds no rig and the name appears nowhere.
    lightRig(lamps.map(([x, z, rot]) => ({
      pos: new THREE.Vector3(x + Math.sin(rot) * 0.84, 4.1, z + Math.cos(rot) * 0.84),
      colour: C.lampGlow, power: preset.lampPower, range: 16,
    })), 5, 'street-lamp');
  }

  placeProps(w, prop('trash_bin'), [
    { pos: [-5.6, 0, -12], rot: 0.4 }, { pos: [5.6, 0, -22], rot: 2.1 },
    { pos: [12, 0, -5.8], rot: 1.2 }, { pos: [12, 0, 6.8], rot: 0.2 },
    { pos: [30.8, 0, -16], rot: 2.6 },
  ], { name: 'bin.run' });

  placeProps(w, prop('mailbox'), [
    { pos: [-5.8, 0, -22], rot: HALF }, { pos: [22, 0, 6.8], rot: Math.PI },
  ], { name: 'mailbox.run' });

  // The kiosk is a solid object and used not to be one — you walked through it.
  // The collider is the body, 0.95 square, not the prop's bounds: the roof
  // oversails to 1.02 and an eave you can walk under has no business narrowing
  // a footway. Square, so the quarter-turns cost it nothing.
  const BOOTH_SOLID = { size: [0.95, 2.35, 0.95] };
  placeProps(w, prop('phone_booth'), [
    { pos: [5.9, 0, -6.4], rot: -HALF, solid: BOOTH_SOLID },
    { pos: [19.4, 0, -8.5], rot: HALF, solid: BOOTH_SOLID },
  ], { name: 'booth.run' });

  // The promenade's benches all look at the water, which on Night 2 is the only
  // thing in Port Orin worth looking at.
  placeProps(w, prop('bench'), [
    { pos: [4, 0, 6.6], rot: Math.PI }, { pos: [14, 0, 6.6], rot: Math.PI },
    { pos: [20, 0, 6.6], rot: Math.PI },
  ], { name: 'bench.run' });

  // Where the asphalt runs out. Two runs across the head of Harbour Street,
  // leaving the trail's own mouth open between them.
  const rails = [
    { pos: [18.6, 0, -23.0], rot: HALF }, { pos: [18.6, 0, -26.6], rot: HALF },
    { pos: [-4.4, 0, 7.2], rot: 0 }, { pos: [-0.4, 0, 7.2], rot: 0 },
  ];

  // And both sides of the trail, all the way to the observatory — see
  // TRAIL_FENCE. The rails are laid nose to tail along the offset path, each
  // one the chord between two points a rail apart, so the run stays continuous
  // through a bend and cuts the corner by the few centimetres a straight 4 m
  // rail has to.
  //
  // The invisible wall behind it is a chain of small boxes rather than one long
  // one: a collider is an axis-aligned box and the trail runs north-east, so a
  // box drawn round a diagonal rail would be four metres of it and would take
  // the trail with it. They are 50 cm across, which puts the wall 12 cm proud
  // of the rail rather than the half metre a fatter box would, and 80 cm apart
  // — closer than the 64 cm two of them need to leave a gap the 32 cm player
  // could squeeze through.
  for (const side of TRAIL_FENCE) {
    const path = [side.head, ...offsetPath(TRAIL, side.offset).slice(1, -1), side.tail];
    const line = samplePath(path, 4);
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1];
      const [bx, bz] = line[i];
      rails.push({ pos: [(ax + bx) / 2, 0, (az + bz) / 2], rot: Math.atan2(az - bz, bx - ax) });
    }
    for (const [x, z] of samplePath(path, 0.8)) w.blocker([0.5, 1.0, 0.5], [x, 0, z]);
  }
  placeProps(w, prop('guard_rail'), rails, { name: 'rail.run' });
  // The П is closed everywhere but the trail's mouth. This fence runs down the
  // square's west edge, between the back of Harbour Street's west block and the
  // chapel, and it is the only thing there: without it the player walks out of
  // the square westward, round the back of the whole town, and finds the heath
  // the buildings were meant to be standing in front of.
  w.blocker([1, 5, 7], [18.4, 0, -24.5]);

  // --- Landmarks -----------------------------------------------------------
  // The chapel closes Harbour Street. Its portal faces +Z out of the box, so it
  // needs no turning to look back down the street at the player walking up it.
  placeProp(w, prop('chapel'), { pos: [22.4, 0, -33], name: 'chapel' });
  w.blocker([8.6, 12, 10.6], [22.4, 0, -33.3]);

  placeProp(w, prop('orin_station'), { pos: STATION.pos, rot: STATION.rot, name: 'orin-station' });
  w.blocker([13, 14, 14], [52, 0, -63.6]);
  // The observatory keeps its own supply — which is the whole reason the Dealer
  // is up there on the one night the town's grid is dead. It goes out only in
  // the DRAW, where nothing is lit at all.
  if (nightIndex !== 'draw') {
    for (const z of [-59.4, -64.2]) {
      bulbs.push({ pos: new THREE.Vector3(47.4, 5.6, z), colour: 0xdfe0d4, power: 5, range: 20 });
    }
  }

  // --- The heath -----------------------------------------------------------
  // Firs down both sides of the trail, thinning as it climbs, and never inside
  // 3.4 m of the centreline — a trail you have to push through is a trail the
  // player gets stuck on.
  const firs = [];
  const boulders = [];
  for (let i = 0; i < 90; i++) {
    const x = 16 + rand() * 50;
    const z = -74 + rand() * 48;
    const d = distanceToTrail(x, z);
    if (d < 3.4 || d > 16) continue;
    if (x > 44 && z > -62 && z < -54) continue;        // the station's apron
    firs.push({ pos: [x, 0, z], rot: rand() * Math.PI * 2, scale: 0.78 + rand() * 0.5 });
  }
  // A screen behind the chapel and along the back of the town, so the heath has
  // an edge that is trees rather than fog running out.
  // Two belts behind the town: one along the back of the east block, one north
  // of the block that closes Reef Street. They start clear of those blocks'
  // footprints — a tree inside a building is a tree nobody sees and a collider
  // in a wall — and they take the same clearance from the trail as the scatter
  // does. Without that check the belt's east end grows straight through the
  // trail's second bend, and the walk to the observatory starts inside a fir.
  const belt = (x0, x1, z0) => {
    for (let x = x0; x < x1; x += 3.4) {
      const px = x + rand() * 1.4;
      const pz = z0 - rand() * 4;
      if (distanceToTrail(px, pz) < 3.4) continue;
      firs.push({ pos: [px, 0, pz], rot: rand() * 6.3, scale: 0.8 + rand() * 0.45 });
    }
  };
  belt(8, 34, -34);
  belt(-6, 8, -42);
  // The chapel sits in the middle of the fir field and neither generator knows
  // it is there: the belt runs x 8..34 straight through its footprint, and the
  // scatter reaches z = -26, which is its porch. One grew into the portal.
  //
  // The trees are dropped *here*, after the run is built, and not with a
  // `continue` where they are made: skipping one at the point of generation
  // takes its two rand() calls out of the stream, and every fir and boulder
  // placed after it moves. Filtering the finished list costs nothing and leaves
  // the rest of the town where it already is, to the centimetre.
  //
  // The box is the chapel's own collider, 18.1..26.7 by -38.6..-28.0, with 0.8 m
  // of margin on three sides for the canopy — a fir's crown is wider than the
  // 0.7 m trunk collider — and 2 m in front of the portal, so nothing stands in
  // the doorway the player walks up Harbour Street towards.
  const CHAPEL_CLEAR = { x: [17.3, 27.5], z: [-39.4, -26.0] };
  const standing = firs.filter(({ pos }) => (
    pos[0] < CHAPEL_CLEAR.x[0] || pos[0] > CHAPEL_CLEAR.x[1]
    || pos[2] < CHAPEL_CLEAR.z[0] || pos[2] > CHAPEL_CLEAR.z[1]
  ));
  placeProps(w, prop('fir'), standing, { name: 'fir.run' });
  for (const f of standing) w.blocker([0.7, 3, 0.7], f.pos);

  for (let i = 0; i < 14; i++) {
    const t = 0.1 + rand() * 0.85;
    const seg = Math.min(TRAIL.length - 2, Math.floor(t * (TRAIL.length - 1)));
    const f = t * (TRAIL.length - 1) - seg;
    const x = TRAIL[seg][0] + (TRAIL[seg + 1][0] - TRAIL[seg][0]) * f;
    const z = TRAIL[seg][1] + (TRAIL[seg + 1][1] - TRAIL[seg][1]) * f;
    const side = rand() < 0.5 ? -1 : 1;
    boulders.push({
      // Bedded a few centimetres into the heath: a rock with its base exactly
      // on the ground plane reads as a paper cut-out standing on it.
      pos: [x + side * (3.0 + rand() * 2.4), -0.06, z + (rand() - 0.5) * 3],
      rot: rand() * Math.PI * 2,
      scale: 0.7 + rand() * 0.8,
    });
  }
  // A few more along the shore east of the town, which is where the grass stops
  // and the water starts and there is otherwise nothing to say so.
  for (let x = 34; x < 60; x += 3.4) {
    boulders.push({ pos: [x + rand(), -0.06, 6.4 + rand() * 0.6], rot: rand() * 6.3, scale: 0.9 + rand() * 0.7 });
  }
  placeProps(w, prop('boulder'), boulders, { name: 'boulder.run' });

  // One signpost where the town stops. On Night 3 the grid is dead and this is
  // the only edge at the head of the trail for the sky to catch.
  placeProp(w, prop('signpost'), { pos: [26.2, 0, -24.6], rot: 1.15, name: 'signpost' });

  // --- Doors ---------------------------------------------------------------
  //
  // The leaf is the facade module, the chapel's own portal or the hut's; what
  // the reticle looks for is an invisible slab in the opening. That keeps the
  // interaction target off the painted geometry, so a module can be re-modelled
  // without the door moving.
  const doorMeshes = {};
  for (const [key, spec] of Object.entries(DOORS)) {
    const [x, z] = spec.pos;
    const vertical = spec.facing === 'east' || spec.facing === 'west';
    const size = vertical ? [0.2, 2.2, 1.2] : [1.2, 2.2, 0.2];
    const leaf = trigger(size, [x, 0, z]);
    leaf.name = 'door-' + key;
    w.add(leaf);
    doorMeshes[key] = leaf;
  }

  // --- The lamps over the doors --------------------------------------------
  //
  // A dim light at each door so the player can find them in the fog, and now a
  // fixture holding it. Both come off the same placement, so the bulb cannot
  // drift away from the lantern that is supposed to contain it.
  const lanterns = [];
  for (const key of DOOR_LANTERN_KEYS) {
    const { mount, glass, rot } = doorLantern(key);
    lanterns.push({ pos: mount, rot });
    bulbs.push({
      pos: new THREE.Vector3(glass[0], glass[1], glass[2]),
      colour: 0xffb765, power: 9, range: 7,
    });
  }
  placeProps(w, prop('door_lantern'), lanterns, { name: 'door-lantern.run' });

  lightRig(bulbs, 3, 'town-bulb');

  // --- The objective arrow --------------------------------------------------
  //
  // Unlit and, like the lantern's own panes, **unfogged**: the fog is what the
  // marker exists to beat, and a marker that fades into it at twenty metres has
  // told the player nothing they could not already see. It still respects the
  // depth buffer, so a door round the corner is hidden by the corner — this
  // says which door, not where the walls are not.
  //
  // `depthWrite` is off because it is a transparent quad and the halo would
  // otherwise punch its own bounding box out of whatever is drawn behind it.
  const markMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(MARK.w, MARK.h).translate(0, MARK.h / 2 - MARK.tip, 0),
    new THREE.MeshBasicMaterial({
      map: loadTexture('/assets/ui/waypoint_arrow.webp'),
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  markMesh.name = 'objective-arrow';
  markMesh.visible = false;
  markMesh.matrixAutoUpdate = true;      // it turns, bobs and scales every frame
  w.add(markMesh);

  // The DRAW ending rebuilds this town with an explicit preset, to stand the
  // player on the seawall in the dark and let them look at a sky with no band
  // left in it. Nothing is being asked of them there, so that town has no
  // arrow in it — and `sea-and-sky` reads its two strips of that same frame.
  const marking = presetKey === null;
  const markAt = new THREE.Vector3();

  /**
   * Puts the arrow over the door the night is asking for.
   *
   * Two things beyond the position. It turns to face the camera about Y only,
   * so it stays upright rather than lying back as you walk under it; and it
   * grows with distance up to `maxScale`, which is what "visible from the far
   * end of the street" costs on a 0.45 m quad in a 480p buffer — 45 m away it
   * would otherwise be four pixels. Held at 1x inside `near`, so the thing you
   * are standing in front of is the small one.
   */
  function updateMark(camera, elapsed) {
    const key = marking ? game.townObjectiveDoor?.() : null;
    markMesh.visible = !!(key && DOOR_MARKS[key]);
    if (!markMesh.visible) return;

    const { tip } = doorMark(key);
    markAt.set(tip[0], tip[1], tip[2]);
    const dist = camera.position.distanceTo(markAt);
    const scale = Math.min(MARK.maxScale, Math.max(1, dist / MARK.near));
    markMesh.scale.setScalar(scale);
    // A slow bob, scaled with the arrow so it reads as the same movement at
    // every distance rather than dying away exactly where it is needed most.
    markMesh.position.set(markAt.x, markAt.y + Math.sin(elapsed * 2.1) * 0.06 * scale, markAt.z);
    markMesh.rotation.y = Math.atan2(
      camera.position.x - markAt.x,
      camera.position.z - markAt.z,
    );
  }

  // --- Bounds and invisible ends of the world -----------------------------
  //
  // These back up the facades and must never outrun them. The east wall of Reef
  // Street in particular stops where the buildings do, at the mouth of the
  // Esplanade: running it the full length of the street, as it once did, seals
  // the only turn out of Reef Street and makes the later keepers and the whole
  // of Night 3 unreachable on foot, with every door still reporting itself
  // open. Nothing that only inspects state can see that; only walking can.
  //
  // Each wall stands half a metre into the street from its building line, which
  // is what keeps the player clear of a windowsill projecting a third of one.
  for (const run of Object.values(RUNS)) {
    // The wall's *face* stands half a metre into the street from the building
    // line and the metre of thickness goes back into the block. Centring the
    // box on the face instead puts that metre on the pavement, which pushes
    // the player out onto the carriageway and leaves every door a metre and a
    // half out of reach with the prompt still saying it is open.
    const face = -run.normal;
    const at = run.cross + face * 0.5;
    const mid = run.from + run.len / 2;
    if (run.axis === 'z') w.blocker([1, 14, run.len], [at + run.normal * 0.5, 0, mid]);
    else w.blocker([run.len, 14, 1], [mid, 0, at + run.normal * 0.5]);
  }
  // The shore east of the town, where the grass ends and the water begins.
  w.blocker([28, 4, 1], [48, 0, 6.9]);
  w.bounds = new THREE.Box3(new THREE.Vector3(-6, 0, -72), new THREE.Vector3(60, 0, 19));

  // --- Light ---------------------------------------------------------------
  w.add(new THREE.HemisphereLight(0x4a5468, 0x14120e, preset.ambient));
  // The horizon itself throws a little cold light from the south-east. Scaled
  // by the band, because that light *is* the band: when it goes, so does this.
  const horizonFill = new THREE.DirectionalLight(0xdfe6f0, preset.band * 1.3);
  horizonFill.position.set(25, 1.5, 40);
  w.add(horizonFill);

  w.spawn = { position: new THREE.Vector3(-2.0, 0, -24), yaw: Math.PI };

  // --- Interaction ---------------------------------------------------------
  for (const [key, mesh] of Object.entries(doorMeshes)) {
    w.interact({
      id: key,
      target: mesh,
      label: () => game.townDoorLabel(key),
      enabled: () => game.townDoorEnabled(key),
      use: () => game.useTownDoor(key),
    });
  }

  // The seawall itself is worth looking at on the way past.
  const railing = trigger([10, 2, 1.4], [24.5, 0, 7.2]);
  w.add(railing);
  w.interact({
    id: 'horizon',
    target: railing,
    label: () => ui('U004'),
    use: () => game.lookAtHorizon(),
    enabled: () => game.hasHorizonLine(),
  });

  // --- Ambience -------------------------------------------------------------
  //
  // Two zoned beds, and they are deliberately the inverse of one another: where
  // one is loud the other is gone. Zones rather than a falloff from a point,
  // because "you cannot hear the sea from the firs" is a fact about the map —
  // the heath is downwind of the whole town and behind a rise, and a distance
  // model would have the sea audible out at the station simply because nothing
  // is in the way.
  //
  // The boxes are read against the layout at the top of this file. The square
  // at the head of Harbour Street is in both lists on purpose: it is the last
  // of the town and the first of the heath, and `zoneGain` takes the loudest
  // rather than the sum, so standing there is 0.35 of the firs and 0.10 of the
  // water rather than a muddle of both.
  // The boxes may not overlap where they disagree: the loudest wins, so a wide
  // "all the streets" box laid across the square would drown the square's own
  // quieter figure and the head of Reef Street would come out as heath. Both of
  // those were wrong on the first cut. So the two carriageways are separate
  // boxes, Harbour Street's stops at the square's edge, and the heath starts
  // east of Reef Street rather than at a z line drawn across the whole map.
  const SEAFRONT = { x: [-40, 60], z: [-8, 40] };      // the Esplanade and the pier
  const REEF_ST = { x: [-12, 16], z: [-32, -8] };
  const HARBOUR_ST = { x: [16, 36], z: [-22, -8] };    // stops at the square
  const HEATH = { x: [24, 70], z: [-80, -28] };        // the trail, the firs, the station

  w.sound({
    id: 'ocean_waves',
    zones: [
      { ...SEAFRONT, gain: 1.0 },
      { ...REEF_ST, gain: 0.25 },
      { ...HARBOUR_ST, gain: 0.25 },
      { ...SQUARE, gain: 0.10 },
    ],
    floor: 0,
  });
  w.sound({
    id: 'park_ambiance',
    zones: [
      { ...HEATH, gain: 1.0 },
      { ...SQUARE, gain: 0.35 },
    ],
    floor: 0,
  });

  // The sea reads uTime out of the same uniform the sky does, so one update
  // drives both and the swell can never drift out of step with the horizon.
  //
  // The light pool is re-aimed on a timer rather than every frame: a slot only
  // changes hands when the player has walked a light's whole range, and at ten
  // times a second that is still several frames of warning.
  let sinceRetarget = 1;
  retargetLights(game.player.camera);
  updateMark(game.player.camera, 0);
  w.tick = (dt, camera, elapsed) => {
    sky.update(camera, elapsed);
    updateMark(camera, elapsed);
    sinceRetarget += dt;
    if (sinceRetarget > 0.1) { sinceRetarget = 0; retargetLights(camera); }
  };

  return w;
}
