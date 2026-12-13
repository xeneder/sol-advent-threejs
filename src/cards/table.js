// The card match, played on a 3D table.
//
// Three fixed columns run left to right: Dawn, Zenith, Dusk. The player's five
// cards sit in a rack at the near edge; the opponent's three sit face down
// opposite and are revealed one per phase, exactly as scripted in Opponents.

import * as THREE from 'three';
import { ui } from '../core/lang.js';
import { Tweens, EASE } from '../core/tween.js';
import { cardTexture, cardBackTexture, phaseIcon, CARD_ASPECT } from './faces.js';
import { showCardPreview, hideCardPreview } from '../ui/cardPreview.js';
import { PHASES, PHASE_UI, score, phaseOutcome, matchOutcome, RESULT_UI } from './rules.js';
import { PROP_BY_ID } from '../world/props/index.js';
import { placeProp } from '../world/props/build.js';
import { tiled } from '../world/kit.js';
import { sfx } from '../audio/sfx.js';
import { PHASE_SFX } from '../audio/sounds.js';

const CARD_W = 0.235;
const CARD_H = CARD_W / CARD_ASPECT;

const TABLE_Y = 0.755;
const COLUMN_X = [-0.40, 0, 0.40];

// Cards played into a column lie flat on the felt, the way played cards do.
const FLAT = -Math.PI / 2;
const FACE_DOWN = Math.PI / 2;

// Cards still in hand are held, not laid down: they lean back off the table
// edge so their faces angle toward the player, as a real hand is held.
const HAND_LEAN = 0.45;                                  // radians off the felt
const HAND_TILT = FLAT + HAND_LEAN;
// Rotating about the card's centre would push its lower edge through the
// table, so the row is raised by exactly the half-height that the lean sinks.
const HAND_Y = (CARD_H / 2) * Math.sin(HAND_LEAN);

// --- The depth budget ---------------------------------------------------------
//
// Four things share the felt front to back, and there is exactly enough room
// for them: the phase plaque, the opponent's card, the player's card and the
// held hand. They used to overlap — the opponent's card ran z -0.444..-0.116
// and the player's -0.184..0.144, so 6.8 cm of every column was two cards on
// the same felt at the same y 0.761, an overlap and a z-fight at once.
//
// The rows are derived from the two ends rather than written out, so the budget
// cannot drift: move ROW_GAP or PLAQUE_D and everything downstream re-solves.
const FELT_FAR = -0.67;                    // the prop's felt opening, far edge
const FELT_MARGIN = 0.015;                 // the plaque stands off the far rail
// The near end of the budget is the frame, not the felt. A hand card leans
// *away* from the player, so the thing that reaches the bottom of the picture
// is its lower edge, lying on the felt — and there the bottom of the frame
// crosses at z 0.560. That was measured off the running game, not derived: the
// camera's aspect is what the window gives it, and the first cut of this ran
// the hand 6 px off the bottom of a 720p frame because it was solved against
// the card's top edge instead. 2.5 cm of the 0.560 is left as margin.
const HAND_NEAR = 0.535;
const PLAQUE_W = 0.36;                     // 0.40 column centres, so this is the
const PLAQUE_D = 0.15;                     // widest a plaque can be and not touch
                                           // its neighbour
const HAND_HALF = (CARD_H / 2) * Math.cos(HAND_LEAN);   // a leaning card's depth
const HAND_SPACING = 0.28;                 // 4.5 cm between cards, was 1.5

// Whatever the four rows do not use, split evenly between the three joins.
const ROW_GAP = (HAND_NEAR - FELT_FAR - FELT_MARGIN - PLAQUE_D
  - 2 * CARD_H - 2 * HAND_HALF) / 3;

const PLAQUE_Z = FELT_FAR + FELT_MARGIN + PLAQUE_D / 2;
const OPPONENT_Z = PLAQUE_Z + PLAQUE_D / 2 + ROW_GAP + CARD_H / 2;
const PLAYER_Z = OPPONENT_Z + CARD_H + ROW_GAP;
const HAND_Z = PLAYER_Z + CARD_H / 2 + ROW_GAP + HAND_HALF;

// The opponent's three cards wait here, face down, at their own row's depth, so
// the reveal is a straight slide along x. Clear of the right column by 4.5 cm.
const DECK_X = 0.68;

// A card flipping about its own centre stands (CARD_H / 2) * sin(PI t) tall at
// the moment t of the flip, and the reveal lifted it by 0.07 * sin(PI t) — the
// same curve, a fifth of the amplitude — so it swung 8.8 cm through the felt at
// halfway. Because both are that one sine, lifting by the half-height instead
// makes the bottom edge ride exactly level, and the 6 mm is the clearance.
const FLIP_LIFT = CARD_H / 2 + 0.006;

// The lamps hang from a rose at 2.685 so the shade's mouth lands at y 1.70,
// where the bare cones that preceded them had theirs.
const LAMP_ROSE_Y = 2.685;
const LAMP_X = [0, -0.62, 0.62];
const LAMP_Z = -0.1;

// The middle lamp is the room; the outer pair is fill the station turns on for
// the final game. They used to be three of the same 15 W bulb, which trebled
// the light over the table and blew 1.73% of the frame to flat white — the
// card faces lose their paint there, and the felt goes pale. At 6 the station
// still reads brighter and wider-lit than a keeper's room (mean 63/67/36
// against 52/54/28) and clipping drops to 0.23%. Both numbers are measured on
// the real frame, held at the result with all six cards down;
// `.compare/final-lamps/` has the sweep.
const LAMP_POWER = 15;
const LAMP_POWER_OUTER = 6;

const OUTCOME_UI = { win: 'U022', lose: 'U023', tie: 'U024' };

const PLAQUE_INK = '#d8cfb8';
// Idle and lit. Both were far too low once the fog was taken off the plaques —
// the old 0.28 / 0.95 were compensating for nothing but the fog eating them.
const PLAQUE_IDLE = 0.55;
const PLAQUE_LIT = 1.0;

/** The room as a match starts. The endings change all three; play() restores. */
const ROOM = { background: 0x030303, fog: 0x050505, ambient: 0.45 };

/** One card: a group holding a front quad and a back quad, so it can flip. */
function makeCard(cardId) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(CARD_W, CARD_H);

  // alphaTest rather than blending: the rounded corners are a hard cut, so the
  // cut-away pixels can be discarded outright and depth sorting stays exact.
  const cut = { transparent: true, alphaTest: 0.5, side: THREE.FrontSide };
  const front = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ ...cut, map: cardTexture(cardId) }));
  const back = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ ...cut, map: cardBackTexture() }));
  back.rotation.y = Math.PI;

  group.add(front, back);
  group.userData.cardId = cardId;
  group.userData.front = front;
  group.userData.settled = false;   // true only when no tween owns the card
  group.userData.faceUp = false;
  return group;
}

/** A card is settled once no tween owns it, which makes it safe to hit-test. */
function settle(card) {
  card.userData.settled = true;
}

export class CardTable {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.02, 30);
    this.tweens = new Tweens();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-2, -2);
    this.hand = [];
    this.hovered = null;
    this.awaitingPick = null;
    this.active = false;
    this.previewCard = null;
    this.$hits = [];
    this.$ndc = new THREE.Vector3();
    this.#build();
  }

  #build() {
    const s = this.scene;
    s.background = new THREE.Color(ROOM.background);
    s.fog = new THREE.FogExp2(ROOM.fog, 0.55);

    // --- Floor ---
    // The room used to be a black void and the table floated in it, which was
    // fine while the table had no legs. `card_table` has four, and the frame
    // shows their feet, so they need something to stand on. `wooden_planks` is
    // the sheet that shipped for the pier and that nothing ever read; the tint
    // takes it from sunlit decking to boards in a room lit by one bulb.
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.1, 6),
      tiled('/assets/surfaces/wooden_planks.webp', [6, 6], 2.0, { color: 0x5f564a }),
    );
    floor.position.set(0, -0.05, 0);
    floor.name = 'card-room.floor';
    s.add(floor);

    // --- Table and the chair opposite ---
    // `pos` is centre X/Z and bottom Y, as everywhere else. The prop's felt top
    // face is y 0.755 exactly, which is TABLE_Y, and its footprint is the rim
    // the two boxes here used to draw — so it drops in without moving a card.
    placeProp(s, PROP_BY_ID.get('card_table'), { pos: [0, 0, 0.02], name: 'card-room.table' });

    // One chair, not two. The camera sits at z 0.86 looking down, and a chair on
    // the player's side projects to ndc y -1.85 — it cannot appear in frame at
    // any point of any match, so it would be geometry nobody ever sees. The
    // opponent's stands under the silhouette, far enough back to clear the rail.
    placeProp(s, PROP_BY_ID.get('table_chair'), { pos: [0, 0, -1.15], name: 'card-room.chair' });

    // --- Phase plaques engraved on the felt ---
    this.plaques = COLUMN_X.map((x, i) => {
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(PLAQUE_W, PLAQUE_D),
        // `fog: false` is the single biggest thing here. FogExp2(0.55) at the
        // 1.7 m these sit from the camera was washing 58% of them away, and on
        // top of an 0.28 opacity that left about a tenth of the ink actually
        // reaching the screen. Fog belongs on the room, not on its lettering.
        new THREE.MeshBasicMaterial({
          map: this.#phaseLabel(i), transparent: true, opacity: PLAQUE_IDLE, fog: false,
        }),
      );
      plaque.rotation.x = FLAT;
      plaque.position.set(x, TABLE_Y + 0.002, PLAQUE_Z);
      s.add(plaque);
      return plaque;
    });

    // --- The opponent: a silhouette, never a modelled character ---
    const dark = new THREE.MeshLambertMaterial({ color: 0x0b0b0c, flatShading: true });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.6, 0.26), dark);
    torso.position.set(0, 1.06, -0.98);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.2), dark);
    head.position.set(0, 1.47, -0.98);
    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.2), dark);
    shoulderL.position.set(-0.40, 0.99, -0.90);
    shoulderL.rotation.z = 0.25;
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 0.38;
    shoulderR.rotation.z = -0.25;
    this.silhouette = new THREE.Group();
    this.silhouette.add(torso, head, shoulderL, shoulderR);
    s.add(this.silhouette);

    // --- Light: hanging bulbs, everything else falls into the dark ---
    // Three of them, because the DRAW ending needs "the three lamps above the
    // table go dark at once" (E202). Only the middle one is lit for an ordinary
    // match; the station turns the outer pair on for the final game.
    // The shades themselves are out of frame and always were: at y 1.70 they
    // project to ndc y 2.20 against a top edge of 1.336 at that depth, and the
    // bare cones that stood here were just as invisible. The prop goes in
    // anyway, because `setLamps` should be putting out a real fitting with a
    // bulb in it rather than a primitive, and because the gallery's `table` set
    // is otherwise a lamp short. Bringing one into frame would mean dropping it
    // 36 cm, into the play area in front of the silhouette; the camera cannot
    // move to fix that, `card-inspect` is written against it.
    const lampProp = PROP_BY_ID.get('hanging_lamp');
    this.lamps = LAMP_X.map((x, i) => {
      const fixture = placeProp(s, lampProp, { pos: [x, LAMP_ROSE_Y, LAMP_Z], name: 'card-room.lamp' });
      const power = i === 0 ? LAMP_POWER : LAMP_POWER_OUTER;
      const light = new THREE.PointLight(0xffdba6, power, 5.5, 2);
      light.position.set(x, 1.70, LAMP_Z);
      s.add(light);
      return { fixture, light, power };
    });
    // A global multiplier rather than writing intensities directly, so the
    // per-frame flicker below cannot undo a dim that the ending asked for.
    this.lampLevel = 1;
    this.ambient = new THREE.HemisphereLight(0x33302a, 0x000000, ROOM.ambient);
    s.add(this.ambient);
    this.setLamps(1);

    this.camera.fov = 55;
    this.camera.position.set(0, 1.60, 0.86);
    this.camera.lookAt(0, TABLE_Y, -0.05);
  }

  /**
   * Renders the phase glyph and its name into a texture for the felt plaques.
   *
   * The glyph is *above* the word rather than beside it, which is the whole
   * reason these became readable. Side by side, the word was competing for
   * width with the glyph — and width is the one dimension a plaque has none of,
   * because 0.40 m column centres cap it at 0.36 m however much felt is spare.
   * Depth was free. Stacked, the word gets the full width and the glyph costs
   * depth that nothing else wanted, which took the lettering from about 3 px
   * tall in the 480p buffer to about 8.
   *
   * The word is fitted to the width rather than set at a fixed size, because
   * РАССВЕТ is seven characters and DAWN is four; a size that suits one clips
   * or swims for the other, and a new language should not need a visit
   * back here.
   */
  #phaseLabel(index) {
    const W = 384;
    const H = Math.round(W * (PLAQUE_D / PLAQUE_W));       // square texels
    const PAD = 12;
    const phase = PHASES[index];
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const icon = phaseIcon(phase);
    const glyphH = icon ? Math.round(H * 0.40) : 0;
    if (icon) {
      // The glyphs are white on transparent; tint them to match the lettering
      // by painting the ink through the glyph's own alpha.
      const scale = glyphH / icon.height;
      const w = icon.width * scale;
      const box = document.createElement('canvas');
      box.width = Math.max(1, Math.round(w)); box.height = glyphH;
      const bx = box.getContext('2d');
      bx.drawImage(icon, 0, 0, w, glyphH);
      bx.globalCompositeOperation = 'source-in';
      bx.fillStyle = PLAQUE_INK;
      bx.fillRect(0, 0, box.width, box.height);
      ctx.drawImage(box, (W - box.width) / 2, PAD * 0.4);
    }

    // Fit the word to the width it has left. Cinzel's caps sit at about 0.70 em,
    // so the size that fills the remaining depth is the ceiling and the width
    // test is what usually decides.
    // `font` is set before `letterSpacing` on every pass, and the measurement
    // taken after both: the two are independent attributes and the order they
    // are written in has bitten this file's ancestors elsewhere.
    const word = ui(PHASE_UI[phase]);
    let size = Math.floor((H - glyphH - PAD) / 0.70);
    while (size > 8) {
      ctx.font = `700 ${size}px Cinzel, serif`;
      ctx.letterSpacing = `${Math.round(size * 0.10)}px`;
      if (ctx.measureText(word).width <= W - PAD * 2) break;
      size -= 2;
    }

    ctx.fillStyle = PLAQUE_INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, W / 2, glyphH + (H - glyphH) / 2 + size * 0.04);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * How many of the three hanging lamps are lit. The extra pair belongs to the
   * observatory, so an ordinary keeper's room keeps its single bulb.
   */
  setLamps(count) {
    this.lamps.forEach((lamp, i) => {
      const on = i < count;
      // The whole fitting, so the shade and its glowing bulb go together — the
      // bulb is an extra off the prop's atlas and hiding only the light would
      // leave it burning inside a dead shade.
      lamp.fixture.visible = on;
      lamp.light.visible = on;
    });
  }

  /**
   * Puts the room back the way a match starts.
   *
   * The endings leave it changed on purpose — flooded with an impossible dawn,
   * or with every lamp dead — and this table outlives them: after the credits
   * the player returns to the title screen and the next run plays its matches
   * on this same scene. Without this, every match after a DRAW is played in the
   * dark.
   */
  #resetRoom() {
    this.lampLevel = 1;
    this.ambient.intensity = ROOM.ambient;
    this.scene.background.setHex(ROOM.background);
    this.scene.fog.color.setHex(ROOM.fog);
    // The plaques are part of what an ending changes now, so they are part of
    // what a match puts back. `dimLamps` leaves all three at zero, and nothing
    // else would restore them: `#highlightColumn` only runs once a phase
    // begins, so a game started again after the DRAW ending would deal onto a
    // felt with no phase names on it at all until the first card went down.
    // -1 matches no column, which is every plaque at PLAQUE_IDLE.
    this.#highlightColumn(-1);
  }

  /**
   * E002: a dawn six hours early floods the observatory.
   *
   * The room is drawn almost entirely by its own light, so brightening it means
   * lifting the fill, the background and the fog together — the fog especially,
   * or the walls come up while the air behind them stays dead black.
   */
  async dawnFlood(seconds = 3.0) {
    const ambient0 = this.ambient.intensity;
    const bg0 = this.scene.background.clone();
    const fog0 = this.scene.fog.color.clone();
    const dawn = new THREE.Color(0xf3ecdd);
    await this.tweens.run((t) => {
      this.ambient.intensity = ambient0 + (2.6 - ambient0) * t;
      this.scene.background.copy(bg0).lerp(dawn, t);
      this.scene.fog.color.copy(fog0).lerp(dawn, t * 0.85);
    }, seconds, EASE.inOut);
  }

  /** E202: the lamps go out together, and the room goes with them. */
  /**
   * E202: every lamp in the observatory goes out and the table goes with it.
   *
   * The plaques have to be faded by hand. They are the one thing on this table
   * drawn with a `MeshBasicMaterial` — unlit and unfogged on purpose, so the
   * phase names stay readable through the room's fog — and the price of that is
   * that taking every light away does not touch them. Put the lamps out and
   * DAWN / ZENITH / DUSK went on hanging at full strength over a felt with no
   * light on it, which is the one frame in the game where there is meant to be
   * nothing at all.
   *
   * Their own opacity is the start of the fade rather than a constant, because
   * one of the three is at `PLAQUE_LIT` and the other two at `PLAQUE_IDLE` when
   * this runs, and they should go out together rather than level off first.
   */
  async dimLamps(seconds = 1.4) {
    const from = this.lampLevel;
    const ambient0 = this.ambient.intensity;
    const ink = this.plaques.map((p) => p.material.opacity);
    await this.tweens.run((t) => {
      this.lampLevel = from * (1 - t);
      this.ambient.intensity = ambient0 * (1 - t);
      this.plaques.forEach((p, i) => { p.material.opacity = ink[i] * (1 - t); });
    }, seconds, EASE.inOut);
    this.lampLevel = 0;
    this.ambient.intensity = 0;
    for (const p of this.plaques) p.material.opacity = 0;
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  // --- Match ---------------------------------------------------------------

  /**
   * Plays one match to completion.
   * @param {object} spec
   * @param {string[]} spec.deck        the player's five card IDs
   * @param {string[]} spec.script      the opponent's three card IDs, in phase order
   * @param {object}   spec.hud         match HUD controller
   * @param {string}   spec.opponentName
   * @param {number}   [spec.lamps]     hanging lamps to light; the observatory
   *                                    uses three so the DRAW ending can kill them
   * @returns {Promise<{result: string, phases: object[]}>}
   */
  async play({ deck, script, hud, opponentName, lamps = 1 }) {
    this.#clearTable();
    // Per match rather than once, so a restart after an ending does not open on
    // a table the ending had put out or flooded with light.
    this.#resetRoom();
    this.setLamps(lamps);
    this.active = true;
    hud.show({ opponent: opponentName, player: ui('U030') });

    // Deal the hand.
    this.hand = deck.map((id, i) => {
      const card = makeCard(id);
      card.position.set(this.#handX(i, deck.length), TABLE_Y + 0.55, HAND_Z + 0.24);
      card.rotation.x = HAND_TILT;
      card.userData.slot = i;
      card.userData.played = false;
      this.scene.add(card);
      return card;
    });
    sfx.play('cards_deal');
    await Promise.all(this.hand.map((card, i) =>
      this.tweens.to(card, {
        'position.y': TABLE_Y + 0.004 + HAND_Y + i * 0.0005,
        'position.z': HAND_Z,
      }, 0.34, EASE.out).then(() => {
        card.userData.faceUp = true;
        settle(card);
      }),
    ));

    // The opponent's three, face down, stacked at their own row's depth. They
    // used to wait 24 cm behind it, which put the stack half under the far rail
    // once the row moved back to make space for the plaque.
    this.opponentCards = script.map((id, i) => {
      const card = makeCard(id);
      card.position.set(DECK_X, TABLE_Y + 0.004 + i * 0.0012, OPPONENT_Z);
      card.rotation.x = FACE_DOWN;
      this.scene.add(card);
      return card;
    });

    const phases = [];
    for (let i = 0; i < PHASES.length; i++) {
      const phase = PHASES[i];
      hud.setPhase(i, ui(PHASE_UI[phase]), phase);
      sfx.play(PHASE_SFX[phase]);
      hud.setHint(ui('U020'));
      this.#highlightColumn(i);

      const chosen = await this.#awaitPick();
      hud.setHint('');
      chosen.userData.played = true;
      chosen.userData.settled = false;
      this.#preview(null);

      // On the frame the card starts moving, not on the click: the pick is a
      // hover the player can still change their mind about, the move is not.
      sfx.play('card_draw');
      await this.tweens.to(chosen, {
        'position.x': COLUMN_X[i],
        'position.y': TABLE_Y + 0.006,
        'position.z': PLAYER_Z,
        'rotation.x': FLAT,
      }, 0.38, EASE.inOut);
      sfx.play('card_place');
      settle(chosen);

      // Opponent reveal: slide in, then flip.
      const opp = this.opponentCards[i];
      sfx.play('card_draw');
      await this.tweens.to(opp, {
        'position.x': COLUMN_X[i],
        'position.z': OPPONENT_Z,
      }, 0.3, EASE.inOut);
      await this.tweens.delay(0.18);
      await this.tweens.run((t) => {
        opp.rotation.x = FACE_DOWN + (FLAT - FACE_DOWN) * t;
        opp.position.y = TABLE_Y + 0.006 + Math.sin(t * Math.PI) * FLIP_LIFT;
      }, 0.42, EASE.inOut);
      // The flip lands the card face up on the felt, so it gets the same sound
      // the player's own card got coming down.
      sfx.play('card_place');
      opp.userData.faceUp = true;
      settle(opp);

      const ps = score(chosen.userData.cardId, phase);
      const os = score(opp.userData.cardId, phase);
      const outcome = phaseOutcome(ps, os);
      phases.push({ phase, player: chosen.userData.cardId, opponent: opp.userData.cardId, playerScore: ps, opponentScore: os, outcome });

      hud.setScores(phases);
      await this.#showPhaseResult(hud, outcome, ps, os, i);
    }

    const result = matchOutcome(phases.map((p) => p.outcome));
    this.#highlightColumn(-1);

    // Clear the cards that were never played, so the verdict reads against the
    // three columns rather than against a half-empty rack. They have to leave
    // the hand first, or update()'s hover spring pulls them straight back.
    const leftovers = this.hand.filter((card) => !card.userData.played);
    for (const card of leftovers) {
      card.userData.played = true;
      card.userData.settled = false;
      card.userData.faceUp = false;
    }
    await Promise.all(leftovers.map((card) => this.tweens.to(card, {
      'position.z': HAND_Z + 0.65,
      'position.y': TABLE_Y - 0.40,
      'rotation.x': FLAT,
    }, 0.4, EASE.in)));

    await this.tweens.delay(0.25);
    hud.banner(ui(RESULT_UI[result]), result === 'victory' ? 'win' : result === 'defeat' ? 'lose' : '');
    hud.setHint('▼');
    await this.#awaitClick();
    hud.banner('');
    hud.setHint('');
    this.active = false;
    return { result, phases };
  }

  async #showPhaseResult(hud, outcome, ps, os, index) {
    hud.phaseDot(index, outcome);
    hud.banner(`${ps} — ${os}`, outcome === 'win' ? 'win' : outcome === 'lose' ? 'lose' : '');
    await this.tweens.delay(0.55);
    hud.banner(ui(OUTCOME_UI[outcome]), outcome === 'win' ? 'win' : outcome === 'lose' ? 'lose' : '');
    await this.tweens.delay(0.9);
    hud.banner('');
  }

  #handX(i, count) {
    const spacing = HAND_SPACING;
    return (i - (count - 1) / 2) * spacing;
  }

  #highlightColumn(index) {
    this.plaques.forEach((p, i) => { p.material.opacity = i === index ? PLAQUE_LIT : PLAQUE_IDLE; });
  }

  #clearTable() {
    this.tweens.clear();
    this.#preview(null);
    for (const card of this.allCards) this.scene.remove(card);
    this.hand = [];
    this.opponentCards = [];
    this.hovered = null;
    this.awaitingPick = null;
  }

  // --- Input ---------------------------------------------------------------

  #awaitPick() {
    return new Promise((resolve) => { this.awaitingPick = resolve; });
  }

  #awaitClick() {
    return new Promise((resolve) => { this.awaitingClick = resolve; });
  }

  setPointer(x, y) {
    this.pointer.set(x, y);
  }

  click() {
    if (this.awaitingClick) {
      const done = this.awaitingClick;
      this.awaitingClick = null;
      done();
      return true;
    }
    if (this.awaitingPick && this.hovered) {
      const done = this.awaitingPick;
      const card = this.hovered;
      this.awaitingPick = null;
      this.hovered = null;
      done(card);
      return true;
    }
    return false;
  }

  /** Every card currently on the table, in either row or in hand. */
  get allCards() {
    return [...this.hand, ...(this.opponentCards ?? [])];
  }

  update(dt, elapsed) {
    this.tweens.update(dt);

    // Above the early return on purpose: the endings dim these lamps after the
    // match has finished, and a tween that nothing reads changes nothing.
    for (const lamp of this.lamps) {
      lamp.light.intensity = (lamp.power + Math.sin(elapsed * 1.7) * 0.4) * this.lampLevel;
    }

    if (!this.active) { this.#preview(null); return; }

    // Any settled, face-up card can be inspected — including the opponent's,
    // which is the one the player most wants to read.
    const inspectable = this.allCards.filter((c) => c.userData.settled && c.userData.faceUp);
    let hit = null;
    if (inspectable.length) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      this.$hits.length = 0;
      this.raycaster.intersectObjects(inspectable, true, this.$hits);
      if (this.$hits.length) {
        let obj = this.$hits[0].object;
        while (obj && !obj.userData.cardId) obj = obj.parent;
        hit = obj;
      }
    }

    // Only an unplayed card in hand answers a click.
    this.hovered = hit && !hit.userData.played ? hit : null;
    document.body.style.cursor = this.hovered && this.awaitingPick ? 'pointer' : 'default';

    // Cards themselves do not move on hover. The texture on a table-scale card
    // is far too coarse to read, so pointing at one opens the same full-size
    // preview the collection uses instead of nudging the model about.
    this.#preview(hit);
  }

  #preview(card) {
    if (card === this.previewCard) return;
    this.previewCard = card;
    if (card) showCardPreview(card.userData.cardId, this.#screenRect(card));
    else hideCardPreview();
  }

  /** Where a card sits on screen, so the preview can pick the far side. */
  #screenRect(card) {
    this.$ndc.copy(card.position).project(this.camera);
    const x = (this.$ndc.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.$ndc.y * 0.5 + 0.5) * window.innerHeight;
    return { left: x - 60, width: 120, top: y - 84, height: 168 };
  }

  /** Re-renders felt plaques after a language change. */
  refreshLabels() {
    this.plaques.forEach((p, i) => {
      p.material.map.dispose();
      p.material.map = this.#phaseLabel(i);
      p.material.needsUpdate = true;
    });
  }
}
