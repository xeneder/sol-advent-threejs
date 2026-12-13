// The apartment. The only modelled interior in the game; it is the
// day hub for all three days, so its interactables read game state rather than
// being rebuilt per day.
//
// The shell is boxes — walls,
// floor, ceiling and the window opening — because a room is boxes; everything
// standing in it now comes from `src/world/props/` through `placeProp`, and the
// greybox stand-ins it replaced are gone rather than hidden.

import * as THREE from 'three';
import { World, mat, unlit, tiled, plane } from './kit.js';
import { PROP_BY_ID } from './props/index.js';
import { placeProp } from './props/build.js';
import { ui } from '../core/lang.js';

// Only one flat colour survives the texture pass: the blown-out daylight in
// the window opening, which is a light source rather than a surface.
const GLOW = 0xfff4dc;

// The three tileable surfaces of the shell. `tile` is metres per repeat.
//
// The tile is set by what the image depicts, not by a round number. A 2 m
// wall tile puts the wallpaper's roses 50 cm apart and the room reads as a
// doll's house; 1.2 m makes them 30 cm, which is a large period repeat rather
// than an absurd one. The floor is herringbone and its blocks want to be about
// 40 cm long, which is a 1 m tile.
//
// That lands the walls at roughly 210 texels a metre against the props' 128.
// The ceiling is the only one of the three with no scale in it at all, so it
// goes coarse and stays out of the way. Anything finer than this is wasted: the
// scene renders into a 480p buffer, where a wall three metres away is about 210
// screen pixels to the metre and a sharper texture only aliases.
const SURFACE = {
  wall: { url: '/assets/surfaces/interior_wall.webp', tile: 1.2 },
  floor: { url: '/assets/surfaces/interior_floor.webp', tile: 1.0 },
  ceiling: { url: '/assets/surfaces/interior_ceiling.webp', tile: 1.6 },
};

/** Day-by-day lighting: the flat gets hotter and sicker as the week goes on. */
// Intensities are in three's physical units, so a room-scale point light needs
// a value in the tens, not single digits.
const DAY_LIGHT = {
  1: { sun: 55, amb: 0.30, tint: 0xffe9c4 },
  2: { sun: 70, amb: 0.26, tint: 0xfff0cf },
  3: { sun: 92, amb: 0.22, tint: 0xfffaf0 },
};

export function buildApartment(game) {
  const w = new World({ name: 'apartment', floorY: 0 });
  const day = game.state.info.day;
  const light = DAY_LIGHT[day] ?? DAY_LIGHT[1];

  w.scene.background = new THREE.Color(0x0a0908);
  w.scene.fog = new THREE.FogExp2(0x2a2018, 0.035);

  /** A wall panel: the face the room sees is `[width, height]`. */
  const wall = (uv) => tiled(SURFACE.wall.url, uv, SURFACE.wall.tile);
  /** Floor and ceiling: the face the room sees is `[width, depth]`. */
  const deck = (s, uv) => tiled(SURFACE[s].url, uv, SURFACE[s].tile);

  // --- Shell --------------------------------------------------------------
  const RX = 3.5;   // half-width  (interior spans -3.5..3.5)
  const RZ = 2.5;   // half-depth
  const H = 2.7;
  const SPAN_X = RX * 2 + 0.4, SPAN_Z = RZ * 2 + 0.4;

  w.box([SPAN_X, 0.2, SPAN_Z], [0, -0.2, 0], deck('floor', [SPAN_X, SPAN_Z]), { solid: false });
  w.box([SPAN_X, 0.2, SPAN_Z], [0, H, 0], deck('ceiling', [SPAN_X, SPAN_Z]), { solid: false });
  w.box([SPAN_X, H, 0.2], [0, 0, -RZ - 0.1], wall([SPAN_X, H]));       // north
  w.box([SPAN_X, H, 0.2], [0, 0, RZ + 0.1], wall([SPAN_X, H]));        // south

  // The east wall is built around a window opening rather than being solid,
  // so the white outside actually shows through the blinds.
  const WIN = { bottom: 0.86, top: 2.10, halfZ: 1.0 };
  const REVEAL_Z = RZ - WIN.halfZ;
  w.box([0.2, WIN.bottom, RZ * 2], [RX + 0.1, 0, 0], wall([RZ * 2, WIN.bottom]));
  w.box([0.2, H - WIN.top, RZ * 2], [RX + 0.1, WIN.top, 0], wall([RZ * 2, H - WIN.top]));
  w.box([0.2, WIN.top - WIN.bottom, REVEAL_Z], [RX + 0.1, WIN.bottom, -(RZ + WIN.halfZ) / 2], wall([REVEAL_Z, WIN.top - WIN.bottom]));
  w.box([0.2, WIN.top - WIN.bottom, REVEAL_Z], [RX + 0.1, WIN.bottom, (RZ + WIN.halfZ) / 2], wall([REVEAL_Z, WIN.top - WIN.bottom]));

  // West wall, split around the doorway. The opening is cut to the door leaf
  // rather than to a round number: it used to be 1.8 m wide with a 1.1 m head
  // over it, which left a full-height slot of nothing either side of the frame
  // and two black stripes on the wall wherever the player stood.
  const DOOR = { halfZ: 0.48, top: 2.02 };
  const JAMB_Z = RZ - DOOR.halfZ;
  w.box([0.2, H, JAMB_Z], [-RX - 0.1, 0, -(RZ + DOOR.halfZ) / 2], wall([JAMB_Z, H]));
  w.box([0.2, H, JAMB_Z], [-RX - 0.1, 0, (RZ + DOOR.halfZ) / 2], wall([JAMB_Z, H]));
  w.box([0.2, H - DOOR.top, DOOR.halfZ * 2], [-RX - 0.1, DOOR.top, 0], wall([DOOR.halfZ * 2, H - DOOR.top]));

  // --- Window: the blown-out outside, then the frame and blinds over it -----
  const windowGlow = plane(WIN.halfZ * 2, WIN.top - WIN.bottom, unlit(GLOW, { fog: false }));
  windowGlow.position.set(RX + 0.02, (WIN.bottom + WIN.top) / 2, 0);
  windowGlow.rotation.y = -Math.PI / 2;
  w.add(windowGlow);

  // Every prop on the east wall turns its own +Z into the room's -X.
  const EAST = -Math.PI / 2;
  // The frame's sill is 6 cm tall and its head 7 cm, so dropping it 6 cm below
  // the opening lands the top of the sill exactly on the opening's floor.
  placeProp(w, PROP_BY_ID.get('window_frame'), { pos: [RX + 0.02, WIN.bottom - 0.06, 0], rot: EAST });
  const blinds = placeProp(w, PROP_BY_ID.get('blinds'), { pos: [RX - 0.10, WIN.bottom + 0.04, 0], rot: EAST });

  // Through-the-wall unit, hung under the sill rather than standing on the
  // floor: the wall below the opening is solid and this is what is in it.
  const ac = placeProp(w, PROP_BY_ID.get('window_ac'), {
    pos: [RX - 0.21, WIN.bottom - 0.50, 0], rot: EAST,
    solid: { size: [0.45, 0.9, 0.95], pos: [RX - 0.2, 0, 0] },
  });

  // --- Door (west wall) ----------------------------------------------------
  // The leaf is 3 cm narrower than the opening and 3 cm shorter than its head,
  // so a slot of pure scene background showed down both sides of it and across
  // the top. What is on the other side of that door is an unlit stair landing,
  // so that is what backs the opening.
  w.box([0.3, 2.2, 1.15], [-RX - 0.32, 0, 0], mat(0x120e0a), { solid: false });

  // +PI/2 turns the leaf's panelled face and its knob into the room.
  const doorLeaf = placeProp(w, PROP_BY_ID.get('apt_door'), {
    pos: [-RX + 0.025, 0, 0], rot: Math.PI / 2,
    solid: { size: [0.16, 2.0, 0.94], pos: [-RX + 0.05, 0, 0] },
  });
  const MAT_X = -RX + 0.35;
  placeProp(w, PROP_BY_ID.get('door_mat'), { pos: [MAT_X, 0, 0], rot: Math.PI / 2 });

  // Both Day 2's newspaper and Day 3's note arrive under the door, one per day,
  // so they share the doormat. Neither is ever a pickup: there are no
  // physics props, so they stay where they landed and are read in place.
  const paper = placeProp(w, PROP_BY_ID.get('newspaper'), { pos: [MAT_X + 0.03, 0.022, -0.12], rot: 0.22 });
  paper.visible = false;
  const note = placeProp(w, PROP_BY_ID.get('note'), { pos: [MAT_X - 0.05, 0.022, 0.18], rot: -0.35 });
  note.visible = false;

  // --- Bed and nightstand (west wall, north of the door) -------------------
  // North of the door, not south: the bed used to run z 0.25 .. 2.25 with its
  // head across the doorway, so the player walked through the mattress to
  // leave the flat.
  placeProp(w, PROP_BY_ID.get('bed'), {
    pos: [-2.90, 0, -1.48], solid: { size: [1.05, 0.9, 2.0], pos: [-2.90, 0, -1.48] },
  });
  placeProp(w, PROP_BY_ID.get('nightstand'), {
    pos: [-2.10, 0, -2.24], solid: { size: [0.5, 0.9, 0.45], pos: [-2.10, 0, -2.24] },
  });
  const phone = placeProp(w, PROP_BY_ID.get('desk_phone'), { pos: [-2.10, 0.55, -2.24], rot: 0.34 });

  // --- CRT television (north wall) ----------------------------------------
  // The set is 16 cm deeper than the stand and overhangs it at the front,
  // which is what a 21" tube on a 50 cm cabinet actually did.
  placeProp(w, PROP_BY_ID.get('tv_stand'), {
    pos: [-0.90, 0, -2.18], solid: { size: [1.1, 1.3, 0.72], pos: [-0.90, 0, -2.10] },
  });
  const tv = placeProp(w, PROP_BY_ID.get('crt_tv'), { pos: [-0.90, 0.52, -2.10] });
  const tvScreenMat = tv.userData.parts.screen.material;
  const tvLight = new THREE.PointLight(0x9fb6c8, 0, 4.2, 2);
  tvLight.position.set(-0.90, 1.05, -1.45);
  w.add(tvLight);

  // --- Desk: beige PC, modem, monitor (south wall) -------------------------
  // Turned to face the room. Left as the prop is built, the drawer fronts, the
  // monitor and the keyboard would all address the wall behind them.
  const DESK = { x: 1.50, z: 2.05, top: 0.74 };
  placeProp(w, PROP_BY_ID.get('desk'), {
    pos: [DESK.x, 0, DESK.z], rot: Math.PI,
    solid: { size: [1.9, 1.0, 0.72], pos: [DESK.x, 0, DESK.z] },
  });
  // The knee hole is the 0.78 m between the desk's two legs; the pedestal is
  // at the other end. The chair, and therefore the screen, belong over it.
  const SEAT_X = DESK.x + 0.48;
  placeProp(w, PROP_BY_ID.get('chair'), {
    pos: [SEAT_X, 0, 1.34], solid: { size: [0.5, 1.0, 0.52], pos: [SEAT_X, 0, 1.34] },
  });

  const monitor = placeProp(w, PROP_BY_ID.get('crt_monitor'), { pos: [SEAT_X, DESK.top, 2.10], rot: Math.PI });
  const monitorMat = monitor.userData.parts.screen.material;
  placeProp(w, PROP_BY_ID.get('beige_pc'), { pos: [1.28, DESK.top, 2.10], rot: Math.PI });
  placeProp(w, PROP_BY_ID.get('modem'), { pos: [1.28, DESK.top + 0.16, 2.10], rot: Math.PI });
  placeProp(w, PROP_BY_ID.get('keyboard'), { pos: [SEAT_X, DESK.top, 1.84], rot: Math.PI });
  // Facing +Z, the player's screen-right is world -X, so the mouse goes to the
  // low side of the keyboard rather than the high one.
  placeProp(w, PROP_BY_ID.get('mouse_pad'), { pos: [SEAT_X - 0.42, DESK.top, 1.86], rot: Math.PI });
  placeProp(w, PROP_BY_ID.get('desk_lamp'), { pos: [0.82, DESK.top, 2.24], rot: Math.PI * 0.86 });
  placeProp(w, PROP_BY_ID.get('waste_bin'), { pos: [0.28, 0, 1.92] });

  // --- Table in the middle: where the box ends up --------------------------
  placeProp(w, PROP_BY_ID.get('coffee_table'), {
    pos: [0.35, 0, 0.35], solid: { size: [1.25, 0.85, 0.8], pos: [0.35, 0, 0.35] },
  });
  const boxGroup = placeProp(w, PROP_BY_ID.get('card_box'), { pos: [0.35, 0.72, 0.35], rot: -0.18 });
  boxGroup.visible = false;

  // --- Lighting ------------------------------------------------------------
  // No shadow maps: hardware of the era had none and the fog carries the mood.
  w.add(new THREE.HemisphereLight(0xfff0d8, 0x2a1f18, light.amb));
  // A metre off the glass rather than half a metre. At half a metre the window
  // frame and the blinds stood inside the light's near falloff and blew out to
  // flat white, which cost the one piece of joinery in the room its texture.
  const sun = new THREE.PointLight(light.tint, light.sun, 14, 2);
  sun.position.set(RX - 1.05, 1.55, 0);
  w.add(sun);
  const fill = new THREE.PointLight(0xffd9a8, 5, 9, 2);
  fill.position.set(-1.2, 2.3, 0.6);
  w.add(fill);

  w.spawn = { position: new THREE.Vector3(-1.7, 0, 1.5), yaw: -0.2 };

  // --- Interaction ---------------------------------------------------------
  const st = game.state;

  w.interact({
    id: 'ac',
    target: ac,
    label: () => ui('U004'),
    use: () => game.say(day === 1 ? ['N003'] : ['N036']),
  });

  w.interact({
    id: 'window',
    target: blinds,
    label: () => ui('U004'),
    use: () => game.say(['N004']),
  });

  w.interact({
    id: 'phone',
    target: phone,
    label: () => ui('U004'),
    use: () => game.say(['N005']),
    enabled: () => day === 1,
  });

  w.interact({
    id: 'tv',
    target: tv,
    label: () => ui('U006'),
    use: () => game.watchTV({ screen: tvScreenMat, light: tvLight }),
  });

  w.interact({
    id: 'pc',
    target: monitor,
    label: () => ui('U007'),
    use: () => game.useComputer({ screen: monitorMat }),
    enabled: () => day >= 2,
  });

  w.interact({
    id: 'door',
    target: doorLeaf,
    label: () => game.doorLabel(),
    use: () => game.useDoor(),
  });

  w.interact({
    id: 'box',
    target: boxGroup,
    label: () => game.boxLabel(),
    use: () => game.useBox(),
    enabled: () => boxGroup.visible,
  });

  w.interact({
    id: 'paper',
    target: paper,
    label: () => ui('U005'),
    use: () => game.readNewspaper(),
    enabled: () => paper.visible,
  });

  w.interact({
    id: 'note',
    target: note,
    label: () => ui('U005'),
    use: () => game.readNote(),
    enabled: () => note.visible,
  });

  // These three arrive off-screen — a knock, a delivery, a shuffle under the
  // door — so they only exist once the story has put them there.
  // Ending B opens with the set already on, so the morning-after scene needs a
  // handle on the screen without going through an interaction.
  w.tvScreen = tvScreenMat;
  w.tvLight = tvLight;

  w.showBox = () => { boxGroup.visible = true; };
  w.showPaper = () => { paper.visible = true; };
  w.showNote = () => { note.visible = true; };
  if (st.flag('opened_box')) boxGroup.visible = true;
  if (day === 2 && st.flag('paper_taken_d2')) paper.visible = true;
  if (day === 3 && st.flag('note_taken_d3')) note.visible = true;

  // --- Ambience ------------------------------------------------------------
  //
  // The flat has no music, so these two
  // are the whole of what is in here. Both are positional and they are the two
  // ends of the same dial: the compressor is the room's hum and merely gets
  // louder at the unit, the PC fan is only there when you lean over the desk.
  //
  // Numbers, since they are the whole behaviour. The room is 7 m across, so at
  // the far corner the compressor is at 1.6 / (1.6 + 0.30 * (7 - 1.6)) = 0.50 —
  // present everywhere, twice as loud at the window. The PC reaches 0.6 / (0.6
  // + 5.0 * 1.4) = 0.08 a metre and a half away, which is a chair's width.
  w.sound({
    id: 'air_conditioner_hum',
    pos: [RX - 0.21, WIN.bottom - 0.05, 0],
    refDistance: 1.6, rolloff: 0.30, maxDistance: 14,
  });
  w.sound({
    id: 'pc_hum',
    pos: [1.28, DESK.top + 0.10, 2.10],
    refDistance: 0.6, rolloff: 5.0, maxDistance: 4,
  });

  // A dying compressor is the apartment's heartbeat. Day 2 makes it stutter.
  // The shake is on the prop's own position, so it has to be applied as an
  // offset from where the prop was placed rather than as an absolute Y.
  const acY = ac.position.y;
  let t = 0;
  w.tick = (dt) => {
    t += dt;
    if (day >= 2) {
      const stutter = Math.sin(t * 0.31) > 0.86 ? 0.25 : 1;   // "chokes and goes silent"
      ac.position.y = acY + Math.sin(t * 21) * 0.0016 * stutter;
    } else {
      ac.position.y = acY + Math.sin(t * 24) * 0.0012;
    }
    if (tvLight.intensity > 0) {
      tvLight.intensity = 0.9 + Math.sin(t * 37) * 0.12 + Math.sin(t * 11.3) * 0.08;
    }
  };

  return w;
}
