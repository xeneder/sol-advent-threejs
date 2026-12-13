// The game controller: owns the renderer, the worlds, the card table, and the
// scripted walk through the story's segments.
//
// Every segment S01–S08 and all three endings run from here. The story is a
// fixed route, so this is a sequence of scenes rather than a system:
// each scene plays its narrative IDs, runs its scripted match and hands the
// player the card the Opponents table says they get.

import * as THREE from 'three';
import { config } from './core/config.js';
import { state, STARTING_CARDS } from './core/state.js';
import { ui, line, pick, onLangChange } from './core/lang.js';
import { RetroRenderer } from './render/retro.js';
import { PlayerController } from './player/controller.js';
import { buildApartment } from './world/apartment.js';
import { buildTown } from './world/town.js';
import { CardTable } from './cards/table.js';
import { initCardFaces, invalidateFaces } from './cards/faces.js';
import { matchHud } from './ui/matchHud.js';
import { stats } from './ui/stats.js';
import { vn } from './ui/vn.js';
import { portraitsForSegment, preloadPortraits } from './ui/portraits.js';
import { openMedia, closeMedia } from './ui/media.js';
import { openGallery } from './ui/galleryHud.js';
import { music } from './audio/music.js';
import { SEGMENT_TRACK, MATCH_TRACK, ENDING_TRACK, warmSetFor } from './audio/tracks.js';
import { sfx } from './audio/sfx.js';
import { setListener } from './audio/context.js';
import { saveDay, loadDay } from './core/save.js';
import { WARM_SFX, STEP_SFX } from './audio/sounds.js';
import { newStepState, advanceSteps } from './audio/footsteps.js';
import {
  setExploring, showPrompt, hidePrompt, showTitles,
  fadeIn, fadeOut, toast, sleep, whileLoading,
} from './ui/ui.js';
import {
  titleScreen, pauseMenu, deckBuilder, collectionScreen, inspectCards,
  closeModal, setSettingsHandler,
} from './ui/modal.js';
import opponents from './data/opponents.json';

const OPPONENTS = Object.fromEntries(opponents.map((o) => [o.id, o]));

/** The three key cards, whose printed values are the hint at the DRAW. */
const KEEPER_CARDS = ['C08', 'C09', 'C10'];

/** Screen tints for the two CRTs in the flat. */
const SCREEN = { off: 0x14171a, tv: 0x8fa4b4, monitor: 0x35573c };

/** Which opponent each town door leads to, and the flag their match sets. */
const DOOR_MEETINGS = {
  reef: { opponent: 'O01', flag: 'gatekeeper_done', segment: 'S02', scene: 'gatekeeperScene' },
  archive: { opponent: 'O02', flag: 'archivist_done', segment: 'S04', scene: 'archivistScene' },
  seawall: { opponent: 'O03', flag: 'counter_done', segment: 'S05', scene: 'counterScene' },
  chapel: { opponent: 'O04', flag: 'apostate_done', segment: 'S06', scene: 'apostateScene' },
  station: { opponent: 'O05', flag: null, segment: 'S08', scene: 'dealerScene' },
};

/**
 * What completing each segment leaves the player holding.
 *
 * Only the debug jumps read this: landing in the middle of the story
 * without the cards and flags of the segments before it would be unplayable.
 * The real playthrough grants all of this through the scenes themselves.
 */
const EARNED = {
  S01: { cards: STARTING_CARDS, flags: ['watched_tv_d1', 'opened_box'] },
  S02: { cards: ['C07'], flags: ['gatekeeper_done'] },
  S03: { cards: [], flags: ['paper_taken_d2', 'read_paper_d2', 'read_bbs_d2'] },
  S04: { cards: ['C08'], flags: ['archivist_done'] },
  S05: { cards: ['C09'], flags: ['counter_done'] },
  S06: { cards: ['C10', 'C11', 'C12'], flags: ['apostate_done'] },
  S07: {
    cards: [],
    flags: ['read_tv_d3', 'read_bbs_d3', 'note_taken_d3', 'read_note_d3', 'inspected_keys_d3'],
  },
  S08: { cards: [], flags: [] },
};

/**
 * The Apostate's meeting, kept as data because two things play it: her scene
 * and the dev-only dialogue preview (Alt+9), which is there to look at her model
 * portrait without a deck build and a match in the way.
 */
const APOSTATE = {
  before: ['N073', 'N074', 'N075', 'N076', 'N077', 'N078', 'N079', 'N080', 'N081', 'N082', 'N083'],
  opponent: 'O04',
  after: ['N084', 'N085'],
  reward: ['C10', 'C11', 'C12'],
  rewardLines: [['N086'], ['N087']],
  farewell: ['N088'],
  next: { door: 'chapel', segment: null },
};

/** On the chapel's step, facing its door (`town.js` DOORS.chapel is at z -28.3). */
const CHAPEL_STEP = { position: new THREE.Vector3(22.4, 0, -25.4), yaw: 0 };

const JUMP_ORDER = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08'];

/** Where a loaded day begins: its morning in the flat. See `core/save.js`. */
const DAY_START = { 1: 'S01', 2: 'S03', 3: 'S07' };

/**
 * Seconds of the modem recording kept on a repeat visit — the CONNECT at the
 * end of the handshake, without the negotiation in front of it.
 */
const DIALUP_TAIL = 3.0;

/** Match result -> ending. */
const ENDING_OF = { victory: 'A', defeat: 'B', draw: 'C' };

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = state;
    this.retro = new RetroRenderer(canvas);
    this.player = new PlayerController(canvas);
    this.table = new CardTable();
    // Held here so the console reaches the *running* module rather than a
    // second copy of it — the same reason `table` and `world` are
    // on the game object.
    this.music = music;
    this.sfx = sfx;
    this.steps = newStepState();
    this.world = null;
    this.mode = 'boot';           // boot | menu | explore | busy | match | gallery
    this.gallery = null;          // set while the model gallery owns the screen
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.raycaster = new THREE.Raycaster();
    this.focus = null;
    this.promptText = null;
    this.$centre = new THREE.Vector2(0, 0);   // reticle, in NDC
    this.$hits = [];
    this.emptyScene = new THREE.Scene();
    // True while the player is walking around in first person. Panels consult
    // it before handing the cursor back: the card table and the menus want it
    // visible, a dialogue over the street does not.
    this.fpsContext = false;
    // One-shot hints, reset when their day starts.
    this.day2Hinted = false;
    this.day3Hinted = false;

    this.retro.onResize = (aspect) => {
      this.player.camera.aspect = aspect;
      this.player.camera.updateProjectionMatrix();
      this.table.setAspect(aspect);
      this.gallery?.setAspect(aspect);
    };
    this.retro.onResize(this.retro.aspect);

    // Panels that need a visible cursor borrow it and give it straight back.
    document.addEventListener('ui:cursor', (e) => {
      if (e.detail) this.player.releaseLock();
      else if (this.fpsContext) this.player.acquireLock();
    });

    setSettingsHandler(() => this.retro.applySettings());
    onLangChange(() => {
      invalidateFaces();
      this.table.refreshLabels();
    });

    this.#bindInput();
  }

  // --- Boot ----------------------------------------------------------------

  async boot() {
    // Card frames, twelve illustrations, three phase glyphs and four fonts, on
    // a black page with nothing on it — about 1.2 s from load to the title
    // screen. The plate is the only thing between the two.
    await whileLoading(async () => {
      await initCardFaces();
      // The table is built before the assets land, so its felt plaques are
      // drawn without the phase glyphs. Redraw them now that the icons exist.
      this.table.refreshLabels();
      this.retro.applySettings();
    });
    this.#loop();
    await this.showTitleScreen();
  }

  async showTitleScreen() {
    this.mode = 'menu';
    music.stop({ fade: 0.9 });
    sfx.setAmbience([]);
    this.fpsContext = false;
    setExploring(false);
    this.player.enabled = false;
    this.player.releaseLock();
    const saved = await loadDay();
    const choice = await titleScreen({ canContinue: saved !== null });
    if (choice === 'continue') return this.continueFrom(saved);
    await this.newGame();
  }

  /**
   * Starts a saved day from its morning.
   *
   * `debugJump` already grants everything the story would have handed over by
   * the segment it lands on, which is exactly what a load needs — so the save
   * does not have to carry a deck, a collection or a flag. One number in, a
   * playable day out.
   */
  continueFrom(day) {
    state.reset();
    return this.debugJump(DAY_START[day] ?? 'S01');
  }

  async newGame() {
    state.reset();
    await this.runSegment();
  }

  // --- Input ---------------------------------------------------------------

  #bindInput() {
    this.canvas.addEventListener('pointerdown', () => {
      if (this.mode === 'match') { this.table.click(); return; }
      if (this.mode === 'explore') this.player.acquireLock();
    });

    addEventListener('pointermove', (e) => {
      if (this.mode !== 'match') return;
      this.table.setPointer(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1,
      );
    });

    addEventListener('keydown', (e) => {
      if (e.repeat) return;

      if (e.code === 'F3') {
        e.preventDefault();
        stats.toggle();
        return;
      }
      if (e.code === 'Escape' && (this.mode === 'explore' || this.mode === 'match')) {
        e.preventDefault();
        this.#pause();
        return;
      }
      if (this.mode !== 'explore') return;

      if (e.code === 'KeyE' && this.focus) {
        e.preventDefault();
        this.#useFocus();
      } else if (e.code === 'KeyC' && state.collection.length) {
        e.preventDefault();
        this.busy(() => collectionScreen(state.collection));
      } else if (e.code === 'KeyB' && state.collection.length >= config.deckSize) {
        e.preventDefault();
        this.busy(() => this.buildDeck());
      }
    });

    // Debug segment jumps. They only exist in the dev server — not in the
    // release, where Alt+7 into the last night is not something a player
    // should find by leaning on a modifier.
    // `debugJump` itself stays either way: loading a save goes through it.
    addEventListener('keydown', (e) => {
      if (!import.meta.env.DEV) return;
      if (!e.altKey || this.mode === 'boot') return;
      if (e.code === 'Digit9') {
        e.preventDefault();
        this.debugApostateDialogue();
        return;
      }
      const index = Number(/^Digit([1-8])$/.exec(e.code)?.[1]);
      if (!index) return;
      e.preventDefault();
      this.debugJump(JUMP_ORDER[index - 1]);
    });
  }

  /**
   * Opens the model gallery directly, without going through the pause menu.
   *
   * The menu route is the one a person uses; this is the one the console uses,
   * so nothing has to find and click a localised button.
   */
  openModelGallery() {
    if (this.mode === 'gallery') return Promise.resolve();
    return openGallery(this);
  }

  /**
   * Drops the player into a segment with everything the story would have given
   * them by then, so any part of the route can be reached in one keystroke.
   */
  debugJump(segment) {
    const upTo = JUMP_ORDER.indexOf(segment);
    for (let i = 0; i < upTo; i++) {
      const earned = EARNED[JUMP_ORDER[i]];
      state.grant(...earned.cards);
      for (const flag of earned.flags) state.setFlag(flag);
    }
    state.refreshMedia();
    state.goTo(segment);
    return this.runSegment();
  }

  /**
   * Dev only (Alt+9): Night 2 at the chapel door, and the Apostate's whole
   * conversation played straight through — no deck build, no match, no cards,
   * no flags. It is a stage for her model portrait and nothing else, so it
   * leaves the story where the jump put it.
   */
  async debugApostateDialogue() {
    if (this.mode === 'busy' || this.mode === 'match') return;
    await this.debugJump('S06');
    this.player.spawn(CHAPEL_STEP);
    await this.busy(async () => {
      vn.setPortrait(null);
      await this.say([
        ...APOSTATE.before, ...APOSTATE.after,
        ...APOSTATE.rewardLines.flat(), ...APOSTATE.farewell,
      ]);
    });
  }

  async #pause() {
    const wasMatch = this.mode === 'match';
    const previous = this.mode;
    this.mode = 'busy';
    this.player.enabled = false;
    this.player.releaseLock();
    setExploring(false);
    // The model gallery is a dev view: `import.meta.env.DEV` is true under
    // the dev server and false in anything vite builds, so the row is gone from
    // the release. `openModelGallery()` stays reachable from the console.
    const choice = await pauseMenu({ onQuit: true, onModels: import.meta.env.DEV });
    if (choice === 'models') {
      await openGallery(this);
      this.mode = previous;
      if (!wasMatch) {
        this.player.enabled = true;
        setExploring(true);
      }
      return;
    }
    if (choice === 'quit') {
      matchHud.hide();
      closeMedia();
      await this.showTitleScreen();
      return;
    }
    this.mode = previous;
    if (!wasMatch) {
      this.player.enabled = true;
      setExploring(true);
    }
  }

  /**
   * Runs an interruption (VN, modal, match) with exploration suspended.
   *
   * Deliberately does *not* drop pointer lock: a dialogue line does not need
   * the cursor, and giving it up would cost the player a click to get moving
   * again. Only the panels that actually need a cursor release it, through the
   * 'ui:cursor' handler above.
   */
  async busy(fn) {
    if (this.mode === 'busy') return undefined;
    const previous = this.mode;
    this.mode = 'busy';
    this.player.enabled = false;
    setExploring(false);
    hidePrompt();
    try {
      return await fn();
    } finally {
      if (this.mode === 'busy') {
        this.mode = previous;
        if (previous === 'explore') {
          this.player.enabled = true;
          setExploring(true);
          this.player.acquireLock();
        }
      }
    }
  }

  #useFocus() {
    const target = this.focus;
    this.busy(async () => { await target.use(); });
  }

  // --- Narrative helpers ---------------------------------------------------

  /** Plays narrative lines in the VN panel. Safe to call from interactions. */
  say(ids, opts) {
    return vn.say(Array.isArray(ids) ? ids : [ids], opts);
  }

  titles(ids, opts) {
    const list = (Array.isArray(ids) ? ids : [ids]).map(line);
    return showTitles(list, opts);
  }

  // --- Worlds --------------------------------------------------------------

  enterWorld(kind, opts) {
    this.world?.dispose();
    this.world = kind === 'town' ? buildTown(this, opts) : buildApartment(this);
    // What a room sounds like is declared beside its geometry, so this is the
    // only place beds are ever started or stopped.
    sfx.setAmbience(this.world.sounds);
    this.player.setWorld({
      colliders: this.world.colliders,
      bounds: this.world.bounds,
      floorY: this.world.floorY,
      pace: this.world.pace,
    });
    this.player.spawn(this.world.spawn);
    return this.world;
  }

  /**
   * `enterWorld` with the ЗАГРУЗКА plate over it. Every scene uses this.
   *
   * The build itself is only 60–170 ms, but it is *synchronous*, and the first
   * frame that draws the result is the expensive one — every material in the
   * new scene compiles its program and every atlas is uploaded on it. Measured
   * headless, that frame is 480 ms for the town against a 85 ms steady state,
   * and none of it can be split up. So the screen is not merely black across a
   * transition, it is black and unresponsive, which is the thing the plate is
   * there to say out loud.
   *
   * `enterWorld` stays as it is underneath, because the console and the model
   * gallery want the bare synchronous call.
   */
  loadWorld(kind, opts) {
    return whileLoading(() => this.enterWorld(kind, opts));
  }

  startExploring() {
    this.mode = 'explore';
    this.fpsContext = true;
    this.player.enabled = true;
    setExploring(true);
    this.player.acquireLock();
  }

  // --- Focus + prompt ------------------------------------------------------

  /**
   * Runs every frame, so it reuses its scratch objects and only touches the DOM
   * when the prompt actually changes. Rebuilding the target list and rewriting
   * textContent each frame was enough garbage and layout work to show up as an
   * occasional hitch mid-turn.
   */
  #updateFocus() {
    if (this.mode !== 'explore' || !this.world) {
      if (this.focus) { this.focus = null; this.promptText = null; hidePrompt(); }
      return;
    }

    this.raycaster.setFromCamera(this.$centre, this.player.camera);
    this.raycaster.far = config.interactRange;

    this.$hits.length = 0;
    this.raycaster.intersectObjects(this.world.collectInteractTargets(), true, this.$hits);

    let found = null;
    for (const hit of this.$hits) {
      const entry = hit.object.userData.interactable;
      if (entry) { found = entry; break; }
    }

    this.focus = found;
    const label = found ? found.label() : null;
    if (label !== this.promptText) {
      this.promptText = label;
      if (label) showPrompt(label);
      else hidePrompt();
    }
  }

  // --- Apartment interactions ---------------------------------------------

  /** The day the flat is currently dressed for. */
  get day() {
    return state.info.day;
  }

  /**
   * The door is the day's exit, the box delivery, and the "wait" button.
   * Which of those it is depends on how far the current day has got.
   */
  doorLabel() {
    if (this.day === 1) return state.flag('opened_box') ? ui('U008') : ui('U004');
    if (this.day === 2) return state.flag('media_d2_count') >= 2 ? ui('U008') : ui('U004');
    return state.flag('final_media_done') ? ui('U008') : ui('U004');
  }

  async useDoor() {
    if (this.day === 1) return this.useDoorDay1();
    if (this.day === 2) return this.useDoorDay2();
    return this.useDoorDay3();
  }

  async useDoorDay1() {
    // Once the box is open, the door is how the player asks for nightfall.
    if (state.flag('opened_box')) {
      await this.waitForNight();
      return;
    }
    // After the knock, opening the door is how the box gets fetched.
    if (state.flag('watched_tv_d1') && !this.boxTaken) {
      sfx.play('door_open');
      await this.say(['N011', 'N012']);
      this.boxTaken = true;
      this.world.showBox();
      // N012 ends with the box in the player's hands; this is it going down on
      // the coffee table, which is where `showBox()` has just put it.
      sfx.play('box_drop');
      return;
    }
    // Otherwise it stays shut: daylight is lethal until the story says so.
    toast(ui('U037'));
  }

  async useDoorDay2() {
    // The newspaper is the first thing Day 2 puts under the door (N037).
    if (!state.flag('paper_taken_d2')) {
      await this.say(['N037']);
      state.setFlag('paper_taken_d2');
      this.world.showPaper();
      return;
    }
    if (state.flag('media_d2_count') < 2) {
      toast(ui('U037'));
      return;
    }
    await this.waitForNight();
  }

  async useDoorDay3() {
    if (!state.flag('final_media_done')) {
      toast(ui('U037'));
      return;
    }
    await this.waitForNight();
  }

  /** The box is the collection on every day but the last, when it is the hint. */
  boxLabel() {
    if (!state.flag('opened_box')) return ui('U004');
    if (this.day === 3 && !state.flag('inspected_keys_d3')) return ui('U004');
    return ui('U011');
  }

  async useBox() {
    if (!state.flag('opened_box')) {
      await this.say(['N013']);
      state.grant(...STARTING_CARDS);
      await this.say(['N014', 'N015', 'N016']);
      state.setFlag('opened_box');
      toast(ui('U036'));
      await this.say(['N017']);
      return;
    }
    // Before the last night the game shows the three keeper cards'
    // printed values outright. It is the one honest hint at the DRAW.
    if (this.day === 3 && !state.flag('inspected_keys_d3')) {
      await inspectCards(KEEPER_CARDS);
      await this.say(['N101']);
      state.setFlag('inspected_keys_d3');
      await this.afterDay3Beat();
      return;
    }
    await collectionScreen(state.collection);
  }

  // --- Media: three skins of one viewer ------------------------------------

  async watchTV({ screen, light }) {
    const day = this.day;
    const first = !state.flag(day === 1 ? 'watched_tv_d1' : day === 2 ? 'read_tv_d2' : 'read_tv_d3');

    sfx.play('tv_button');
    screen.color.setHex(SCREEN.tv);
    light.intensity = 1;
    try {
      const tv = openMedia({ skin: 'tv', titleId: 'U032' });
      if (day === 1) {
        await tv.show('N006');
        await tv.show('N007');
        await tv.show('N008');
        // N009: a break-in the player is not required to read. Its length is
        // the length of `tv_glitch` — the picture and the sound are one event,
        // so the sound is what says how long it lasts and `config.glitchMs` is
        // only the fallback for a frame where it has not decoded yet. The row's
        // own note asks for 0.2–0.4 s and the master is 0.37 s.
        if (first) await tv.flash('N009', sfx.play('tv_glitch') * 1000 || config.glitchMs);
      } else if (day === 2) {
        await tv.show('N045');
        await tv.show('N046');
      } else {
        await tv.show('N092');
        await tv.show('N093');
        await tv.show('N094');       // cut off mid-sentence
        // N095: "the picture collapses into a white circle, the audio continues
        // for several seconds". So the circle is held for as long as `tv_sun`
        // lasts and the line lands over the tail of it.
        await tv.whiteout(sfx.play('tv_sun') * 1000 || undefined);
        await tv.show('N095');
      }
      await tv.done();
    } finally {
      sfx.play('tv_button');
      screen.color.setHex(SCREEN.off);
      light.intensity = 0;
    }

    if (!first) return;
    if (day === 1) {
      state.setFlag('watched_tv_d1');
      await this.knockAtTheDoor();
    } else if (day === 2) {
      state.setFlag('read_tv_d2');
      await this.afterDay2Source();
    } else {
      state.setFlag('read_tv_d3');
      await this.afterDay3Beat();
    }
  }

  async knockAtTheDoor() {
    await sleep(700);
    // N010 is "Тук. Один короткий удар в дверь." — the only sound the script
    // names outright, so it plays *before* the line rather than under it.
    sfx.play('knock');
    await sleep(320);
    await this.say(['N010']);
  }

  async readNewspaper() {
    const paper = openMedia({ skin: 'paper', titleId: 'U033' });
    await paper.show('N038');
    await paper.show('N039');
    await paper.show('N040');
    await paper.done();

    if (state.flag('read_paper_d2')) return;
    state.setFlag('read_paper_d2');
    await this.afterDay2Source();
  }

  async useComputer({ screen } = {}) {
    const day = this.day;
    const first = !state.flag(day === 3 ? 'read_bbs_d3' : 'read_bbs_d2');

    screen?.color.setHex(SCREEN.monitor);
    try {
      const bbs = openMedia({ skin: 'bbs', titleId: 'U034' });
      await this.#dialUp(bbs);
      if (day === 3) {
        await bbs.show('N096');
        await bbs.show('N097');
        await bbs.show('N098');
      } else {
        await bbs.show('N041');
        await bbs.show('N042');
        await bbs.show('N043');
        await bbs.show('N044');
      }
      await bbs.done();
    } finally {
      screen?.color.setHex(SCREEN.off);
    }

    if (!first) return;
    if (day === 3) {
      state.setFlag('read_bbs_d3');
      await this.afterDay3Beat();
    } else {
      state.setFlag('read_bbs_d2');
      await this.afterDay2Source();
    }
  }

  /**
   * The modem handshake, in front of the board.
   *
   * The whole recording the first time — thirteen and a half seconds of a real
   * 1997 dial-up, which is the point of it — and only the CONNECT at the end of
   * it on every visit after. The tail is taken by starting the same buffer near
   * its end rather than by holding a second file: it *is* the end of that
   * handshake, so the two can never drift apart.
   *
   * Skippable throughout, and skipping stops the sound with the screen.
   */
  async #dialUp(bbs) {
    const full = !state.flag('read_bbs_d2');
    const length = sfx.duration('dialup');
    const offset = full ? 0 : Math.max(0, length - DIALUP_TAIL);
    const modem = sfx.voice('dialup', { offset });
    await bbs.dial({ seconds: modem.seconds, onSkip: () => modem.stop(0.35) });
  }

  async readNote() {
    // The note is a piece of paper, not a visit: N100's speaker is the Dealer
    // because he wrote it, and the panel was standing him in the flat to
    // deliver it in person.
    await this.say(['N100'], { faceless: true });
    if (state.flag('read_note_d3')) return;
    state.setFlag('read_note_d3');
    await this.afterDay3Beat();
  }

  /** Any two of the three sources open the night. */
  async afterDay2Source() {
    state.refreshMedia();
    if (state.flag('media_d2_count') < 2 || this.day2Hinted) return;
    this.day2Hinted = true;
    await this.say(['N047']);
  }

  /**
   * Day 3 has four required beats and two consequences: the Dealer's note is
   * pushed under the door once any source has been read (N099), and the last
   * hint lands once all four are done.
   */
  async afterDay3Beat() {
    state.refreshMedia();

    if (!state.flag('note_taken_d3')
      && (state.flag('read_tv_d3') || state.flag('read_bbs_d3'))) {
      await sleep(700);
      await this.say(['N099']);
      state.setFlag('note_taken_d3');
      this.world?.showNote?.();
    }

    if (!state.flag('final_media_done') || this.day3Hinted) return;
    this.day3Hinted = true;
    await this.say(['N102']);
  }

  // --- Town interactions ---------------------------------------------------

  /**
   * Whether a town door is open. This is the whole gate: a door that answers
   * false is not in the interaction raycast at all, so the reticle cannot see
   * it and `useTownDoor` is never reached.
   *
   * **A keeper's own door shuts behind him**, and the flag is what shuts it.
   * The segment cannot be: two of the five meetings deliberately do not turn
   * the segment over. The Apostate is the last stop of Night 2 and has no next
   * address, so `keeperScene` leaves S06 standing and the flag opens the way
   * home instead; the Gatekeeper's S02 stands until `returnHome` advances it.
   * Both doors therefore stayed open on their own segment after their own
   * match, and walking back in replayed the entire meeting — the dialogue, a
   * deck build, a real match, and a reward toast for cards already held.
   *
   * The station is the one door with no flag, and it stays open to the end on
   * purpose: the Dealer's match runs straight into the ending, which is what
   * closes it (`state.goTo('END')`).
   */
  townDoorEnabled(key) {
    if (key === 'home') return this.nightObjectiveDone();
    const meeting = DOOR_MEETINGS[key];
    if (!meeting || meeting.segment !== state.segment) return false;
    return !(meeting.flag && state.flag(meeting.flag));
  }

  townDoorLabel(key) {
    return key === 'home' ? ui('U010') : ui('U004');
  }

  nightObjectiveDone() {
    const meeting = Object.values(DOOR_MEETINGS).find((m) => m.segment === state.segment);
    return meeting?.flag ? state.flag(meeting.flag) : false;
  }

  /**
   * The one door the night is asking for, or null. `town.js` hangs the marker
   * arrow over whatever this names.
   *
   * It asks `townDoorEnabled` rather than matching the segment itself, so the
   * arrow cannot end up over a door the reticle refuses to see. Home carries no
   * meeting and so is not in the list at all: a keeper's flag shuts his door
   * and opens home in the same instant, and from there to the end of the
   * segment home is the only town door still answering yes. Night 3 has no
   * `flag`, so `nightObjectiveDone` is false there and the station holds the
   * arrow to the end.
   */
  townObjectiveDoor() {
    if (this.nightObjectiveDone()) return 'home';
    return Object.keys(DOOR_MEETINGS).find((k) => this.townDoorEnabled(k)) ?? null;
  }

  hasHorizonLine() {
    return state.isNight;
  }

  async lookAtHorizon() {
    await this.say(['N034']);
  }

  async useTownDoor(key) {
    if (key === 'home') {
      await this.returnHome();
      return;
    }
    // The same predicate the reticle is filtered by, not a second copy of it.
    // This is the one that stops a scene being replayed: `enabled()` keeps a
    // shut door out of the raycast, but a door the player is standing at when
    // the flag lands is already the focus, and the two rules have to agree.
    if (!this.townDoorEnabled(key)) return;
    // Every one of these is the player going *inside* — a keeper's room, or the
    // station's annex on the last night.
    sfx.play('door_open');
    await this[DOOR_MEETINGS[key].scene]();
  }

  // --- Deck + match --------------------------------------------------------

  async buildDeck() {
    // The first build opens empty on purpose: the Gatekeeper's whole point is
    // that the choice matters, so it should not be made for the player.
    // Later builds start from the deck they already have.
    const chosen = await deckBuilder(state.collection, state.deck);
    if (chosen) state.setDeck(chosen);
    return state.deck;
  }

  /** Makes sure a legal deck exists before a match starts. */
  async ensureDeck() {
    if (state.deck.length === config.deckSize) return state.deck;
    await this.buildDeck();
    if (state.deck.length !== config.deckSize) state.setDeck(state.autoDeck());
    return state.deck;
  }

  /**
   * Runs one scripted match. Returns { result, phases }.
   * Opponents are scripted — three card IDs come straight from the data.
   *
   * @param {string} opponentId
   * @param {object} [opts]
   * @param {number} [opts.lamps]  hanging lamps over the table
   * @param {boolean} [opts.stay]  leave the table on screen afterwards, so the
   *   endings can play out in the room where the last match was lost or won
   */
  async runMatch(opponentId, { lamps = 1, stay = false } = {}) {
    const opponent = OPPONENTS[opponentId];
    const deck = await this.ensureDeck();

    const previous = this.mode;
    this.mode = 'match';
    this.fpsContext = false;
    vn.hide();
    setExploring(false);
    this.player.releaseLock();      // the table is played with the mouse

    // Short, because the fade either side of it is 420/520 ms and a 1.2 s
    // crossfade would still be running when the table is already lit.
    music.play(MATCH_TRACK[opponentId], { fade: 0.6 });
    // The table is a room of its own: the street's sea and firs do not carry
    // into it, and neither does the flat's compressor.
    sfx.setAmbience([]);
    await fadeOut(420);
    await fadeIn(520);

    const outcome = await this.table.play({
      deck,
      script: opponent.script,
      hud: matchHud,
      opponentName: pick(opponent.name),
      lamps,
    });

    state.lastMatch = { opponent: opponentId, ...outcome };
    if (stay) {
      matchHud.hide();
      // The Dealer's is the only match nobody walks away from: `runEnding` puts
      // its own theme up over the table, so the fight theme is left running.
      return outcome;
    }

    this.#segmentMusic({ fade: 0.6 });
    sfx.setAmbience(this.world?.sounds ?? []);
    await fadeOut(420);
    matchHud.hide();
    this.mode = previous;
    await fadeIn(520);
    if (previous === 'explore') {
      this.fpsContext = true;
      this.player.acquireLock();
    }
    return outcome;
  }

  /**
   * The shape every keeper's meeting has: talk, build a deck, play, take the
   * reward, hear the send-off. The first four matches never block
   * progress, so no result is consulted here.
   */
  async keeperScene({ before, opponent, after, reward, rewardLines, farewell, next }) {
    vn.setPortrait(null);
    await this.say(before);
    await this.buildDeck();
    await this.runMatch(opponent);
    await this.say(after);

    state.grant(...reward);
    toast(ui('U036'));
    for (const ids of rewardLines) await this.say(ids);

    state.setFlag(DOOR_MEETINGS[next.door].flag);
    await this.say(farewell);

    // The next keeper's door opens the moment this one closes: Night 2 is one
    // walk with three stops, not three separate nights. The last keeper has no
    // next address — there the flag opens the way home instead.
    // Nothing announces the address being marked: there is no city map. The
    // address itself is in the farewell that just played.
    if (next.segment) state.goTo(next.segment);
  }

  // --- Segments ------------------------------------------------------------

  /**
   * The music the *world* is under, which is the town's or nothing: the flat is
   * silent (A024's ambience is what belongs in there, and it is not written
   * yet). Matches and endings put their own theme over the top of this and are
   * not routed through here.
   */
  #segmentMusic(opts) {
    const theme = SEGMENT_TRACK[state.segment];
    if (theme) music.play(theme, opts);
    else music.stop(opts);
  }

  /**
   * Fetches and decodes the faces this segment can show, and the next one's.
   *
   * Nothing awaits it: the point is that the decode happens during the fade and
   * the titles rather than on the frame the rise animation starts, where a
   * keeper's entrance played out over an empty gradient. Two segments' worth,
   * because a night advances through its keepers without another transition —
   * S04 already covers all three of Night 2, and this covers the seam from a
   * day into the night after it.
   */
  #warmPortraits() {
    const next = JUMP_ORDER[JUMP_ORDER.indexOf(state.segment) + 1] ?? 'END';
    preloadPortraits([...new Set([
      ...portraitsForSegment(state.segment),
      ...portraitsForSegment(next),
    ])]);
  }

  async runSegment() {
    // The save, written where the day can change and nowhere else.
    saveDay(state.info.day);

    closeModal();
    closeMedia();
    vn.hide();
    matchHud.hide();
    this.mode = 'busy';
    this.player.enabled = false;
    setExploring(false);
    this.#warmPortraits();
    // Warmed before it is asked for, and asked for before the fade, so the
    // crossfade starts on the same frame the segment does rather than a fetch
    // later. The three day segments have no theme and this is what puts the
    // flat back to silence after a night.
    music.warm(warmSetFor(state.segment));
    // Every one-shot in the game is 350 KB and about five seconds of audio, so
    // there is nothing to be gained by splitting them up. Warmed here rather
    // than at boot, because boot is already the slowest 1.2 s in the game.
    sfx.warm(WARM_SFX);
    this.#segmentMusic();

    switch (state.segment) {
      case 'S01': return this.segmentDay1();
      case 'S02': return this.segmentNight1();
      case 'S03': return this.segmentDay2();
      case 'S04':
      case 'S05':
      case 'S06': return this.segmentNight2();
      case 'S07': return this.segmentDay3();
      case 'S08': return this.segmentNight3();
      default: throw new Error('no scene for segment ' + state.segment);
    }
  }

  async segmentDay1() {
    await fadeOut(0);
    this.boxTaken = state.flag('opened_box');
    await this.loadWorld('apartment');
    await this.titles(['N001', 'N002']);
    await fadeIn(900);
    this.startExploring();
  }

  /** Every day ends the same way: the player asks the door for nightfall. */
  async waitForNight() {
    sfx.play('door_open');
    state.advance();
    await this.runSegment();
  }

  async segmentNight1() {
    await fadeOut(600);
    await this.loadWorld('town');
    await this.titles(['N018']);
    await fadeIn(900);
    this.startExploring();
    await this.busy(() => this.say(['N019']));
  }

  /** Night 1, Reef Street 14 — the Gatekeeper and the tutorial match. */
  async gatekeeperScene() {
    vn.setPortrait(null);
    await this.say(['N020', 'N021', 'N022', 'N023', 'N024']);

    await this.buildDeck();

    await this.say(['N025', 'N026']);
    const { result } = await this.runMatch('O01');

    // Deliberately the same beat whatever happened.
    await this.say([result === 'victory' ? 'N027' : 'N028']);
    await this.say(['N029', 'N030', 'N031']);

    state.grant('C07');
    toast(ui('U036'));
    await this.say(['N032']);
    await this.say(['N033']);

    state.setFlag('gatekeeper_done');
    await this.say(['N034']);
  }

  async segmentDay2() {
    await fadeOut(600);
    this.day2Hinted = state.flag('media_d2_count') >= 2;
    await this.loadWorld('apartment');
    await this.titles(['N035']);
    await fadeIn(900);
    this.startExploring();
  }

  async segmentNight2() {
    await fadeOut(600);
    await this.loadWorld('town');
    await fadeIn(900);
    this.startExploring();
  }

  /** Night 2, keeper I — the Archivist. The cards are traced observations. */
  archivistScene() {
    return this.keeperScene({
      before: ['N048', 'N049', 'N050', 'N051', 'N052', 'N053', 'N054', 'N055', 'N056'],
      opponent: 'O02',
      after: ['N057'],
      reward: ['C08'],
      rewardLines: [['N058']],
      farewell: ['N059'],
      next: { door: 'archive', segment: 'S05' },
    });
  }

  /** Night 2, keeper II — the Counter. Where 5 / 5 / 6 comes from. */
  counterScene() {
    return this.keeperScene({
      before: ['N060', 'N061', 'N062', 'N063', 'N064', 'N065', 'N066', 'N067', 'N068', 'N069'],
      opponent: 'O03',
      after: ['N070'],
      reward: ['C09'],
      rewardLines: [['N071']],
      farewell: ['N072'],
      next: { door: 'seawall', segment: 'S06' },
    });
  }

  /**
   * Night 2, keeper III — the Apostate. Hands over the last three cards and
   * explains DRAW as "a state with no next step", which is the whole ending C.
   */
  async apostateScene() {
    await this.keeperScene(APOSTATE);

    // It is getting light at 04:51, an hour before it should. The band
    // on the horizon is the one dial that says so.
    await this.say(['N089']);
    this.world?.sky?.set({ band: 0.74, bandWidth: 0.09 });
  }

  async returnHome() {
    // N090 belongs to the walk back after the chapel: by then the sea has no
    // horizon left, only the white band.
    if (state.segment === 'S06') await this.say(['N090']);
    sfx.play('door_open');
    await fadeOut(700);
    state.advance();
    await this.runSegment();
  }

  async segmentDay3() {
    await fadeOut(600);
    this.day3Hinted = state.flag('final_media_done');
    await this.loadWorld('apartment');
    await this.titles(['N091']);
    await fadeIn(900);
    this.startExploring();
    // The set turns itself on. The player does not choose this one.
    if (!state.flag('read_tv_d3')) {
      await this.busy(() => this.watchTV({ screen: this.world.tvScreen, light: this.world.tvLight }));
    }
  }

  async segmentNight3() {
    await fadeOut(600);
    await this.loadWorld('town');
    await this.titles(['N103']);
    await fadeIn(900);
    this.startExploring();
    await this.busy(() => this.say(['N104']));
  }

  /** Night 3, the Orin Station — the Dealer and the match that ends the story. */
  async dealerScene() {
    vn.setPortrait(null);
    await this.say(['N105', 'N106', 'N107', 'N108', 'N109', 'N110', 'N111']);

    await this.buildDeck();
    await this.say(['N112', 'N113', 'N114']);

    // Three lamps, because the DRAW ending puts them all out at once (E202).
    const { result } = await this.runMatch('O05', { lamps: 3, stay: true });
    state.goTo('END');
    state.ending = ENDING_OF[result];
    await this.runEnding(state.ending);
  }

  // --- Endings -----------------------------------------------------

  /** The final result picks the ending outright. */
  async runEnding(ending) {
    this.fpsContext = false;
    this.player.releaseLock();
    music.play(ENDING_TRACK[ending], { fade: 1.6 });
    if (ending === 'A') await this.endingAdvent();
    else if (ending === 'B') await this.endingLongNight();
    else await this.endingSunriseUnknown();

    await fadeIn(0);
    await this.showTitleScreen();
  }

  /** A — Victory. The sequence completes and something answers. */
  async endingAdvent() {
    await this.say(['E001']);
    // The room fills with a dawn six hours early; E002 names what is happening
    // only after the player has already seen it.
    await this.table.dawnFlood(2.8);
    await this.say(['E002', 'E003']);
    await fadeOut(1500);
    await this.titles(['E004', 'E005'], { hold: 3400 });
  }

  /** B — Defeat. The branch is broken; the curve bends down by one degree. */
  async endingLongNight() {
    await this.say(['E101', 'E102']);

    await fadeOut(1000);
    this.mode = 'busy';
    this.player.enabled = false;
    await this.loadWorld('apartment');
    await this.titles(['E103']);
    await fadeIn(1400);
    await this.say(['E104']);

    // The set is already on when the morning starts; the player only listens.
    this.world.tvScreen.color.setHex(SCREEN.tv);
    this.world.tvLight.intensity = 1;
    const tv = openMedia({ skin: 'tv', titleId: 'U032' });
    await tv.show('E105');
    await tv.done();

    await fadeOut(1200);
    await this.titles(['E106'], { hold: 3400 });
  }

  /** C — DRAW. A state with no next step, and the horizon finally goes out. */
  async endingSunriseUnknown() {
    await this.say(['E201']);
    await this.table.dimLamps(1.6);
    await this.say(['E202', 'E203']);

    // The one shot the whole sky system was built for: the same street with the
    // white band gone entirely.
    await fadeOut(1200);
    this.mode = 'busy';
    this.player.enabled = false;
    await this.loadWorld('town', { preset: 'draw' });
    this.player.spawn({ position: new THREE.Vector3(24.5, 0, 5.4), yaw: Math.PI });
    await fadeIn(2000);
    await sleep(900);
    await this.say(['E204']);

    await fadeOut(1600);
    await this.titles(['E205', 'E206'], { hold: 3400 });
  }

  // --- Loop ----------------------------------------------------------------

  #loop = () => {
    requestAnimationFrame(this.#loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    stats.sample(dt, { renderer: this.retro.renderer, player: this.player });

    if (this.mode === 'gallery' && this.gallery) {
      this.gallery.update(dt);
      this.retro.render(this.gallery.scene, this.gallery.camera, this.elapsed);
      return;
    }

    if (this.mode === 'match') {
      this.table.update(dt, this.elapsed);
      this.retro.render(this.table.scene, this.table.camera, this.elapsed);
      return;
    }

    if (this.world) {
      this.player.update(dt);
      this.world.tick?.(dt, this.player.camera, this.elapsed);
      this.#updateFocus();
      this.retro.render(this.world.scene, this.player.camera, this.elapsed);
      // *After* the draw, deliberately. A throw in here used to skip the render
      // for the rest of the frame, so one bad line in the audio layer blacked
      // the game out entirely — which is exactly what happened while this was
      // being written. The listener is a frame behind now and nobody can hear
      // the difference.
      this.#updateAudio(dt);
    } else {
      this.retro.render(this.emptyScene, this.player.camera, this.elapsed);
    }
  };

  /**
   * The listener, the zoned beds and the footfalls, in that order.
   *
   * Only while a world is on screen: the match, the model gallery and the title
   * screen have no space and no walking in them, and `setAmbience([])` has
   * already taken their beds down.
   */
  #updateAudio(dt) {
    setListener(this.player.camera);
    sfx.update(dt, this.player.position);
    // Not while a panel is up. `player.update()` already zeroes the velocity
    // when control is away, so this is belt and braces — but a dialogue that
    // opens mid-stride would otherwise get the closing footfall over the top
    // of its first line.
    if (this.mode !== 'explore') return;
    const speed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    const { state: next, fire } = advanceSteps(this.steps, {
      speed, bobPhase: this.player.bob.phase, dt,
    });
    this.steps = next;
    if (fire !== null) sfx.play(STEP_SFX[fire]);
  }
}
