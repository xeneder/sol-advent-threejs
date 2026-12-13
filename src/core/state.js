// The game-state skeleton.
//
// This is a scripted state machine, not a simulation: there is no real clock.
// Clock readings and temperatures are narrative titles.

import cards from '../data/cards.json';

/** The story's segments, in fixed order. */
export const SEGMENTS = {
  S01: { day: 1, time: 'day', world: 'apartment', next: 'S02' },
  S02: { day: 1, time: 'night', world: 'town', night: 1, next: 'S03' },
  S03: { day: 2, time: 'day', world: 'apartment', next: 'S04' },
  S04: { day: 2, time: 'night', world: 'town', night: 2, next: 'S05' },
  S05: { day: 2, time: 'night', world: 'town', night: 2, next: 'S06' },
  S06: { day: 2, time: 'night', world: 'town', night: 2, next: 'S07' },
  S07: { day: 3, time: 'day', world: 'apartment', next: 'S08' },
  S08: { day: 3, time: 'night', world: 'town', night: 3, next: 'END' },
  END: { day: 3, time: 'night', world: null, next: null },
};

export const STARTING_CARDS = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06'];

export const CARDS = Object.fromEntries(cards.map((c) => [c.id, c]));

/** Every card ID in workbook order — the shape of a finished collection. */
export const ALL_CARDS = cards.map((c) => c.id);

function blank() {
  return {
    segment: 'S01',
    // The eight story flags, plus the bookkeeping each one is made of.
    // media_d2_count and final_media_done are *derived* from the sub-flags by
    // refreshMedia(), so a source can never be counted twice.
    flags: {
      watched_tv_d1: false,
      opened_box: false,
      gatekeeper_done: false,
      media_d2_count: 0,
      archivist_done: false,
      counter_done: false,
      apostate_done: false,
      final_media_done: false,

      // Day 2 sources; any two of the three open the night.
      paper_taken_d2: false,
      read_paper_d2: false,
      read_bbs_d2: false,
      read_tv_d2: false,

      // Day 3 beats; all four are required before the last night (S07).
      read_tv_d3: false,
      read_bbs_d3: false,
      note_taken_d3: false,
      read_note_d3: false,
      inspected_keys_d3: false,
    },
    collection: [],
    deck: [],
    lastMatch: null,   // { opponent, result, phases }
    ending: null,      // 'A' | 'B' | 'C'
  };
}

class GameState extends EventTarget {
  constructor() {
    super();
    Object.assign(this, blank());
  }

  reset() {
    Object.assign(this, blank());
    this.#emit('reset');
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  // --- Segment ------------------------------------------------------------
  get info() {
    return SEGMENTS[this.segment];
  }

  /** True while the player is out in Port Orin rather than in the apartment. */
  get isNight() {
    return this.info.time === 'night';
  }

  goTo(segment) {
    if (!SEGMENTS[segment]) throw new Error('unknown segment: ' + segment);
    const from = this.segment;
    this.segment = segment;
    this.#emit('segment', { from, to: segment });
  }

  advance() {
    const next = this.info.next;
    if (next) this.goTo(next);
    return next;
  }

  // --- Flags --------------------------------------------------------------
  flag(name) {
    return this.flags[name];
  }

  setFlag(name, value = true) {
    if (!(name in this.flags)) throw new Error('unknown flag: ' + name);
    if (this.flags[name] === value) return;
    this.flags[name] = value;
    this.#emit('flag', { name, value });
  }

  /**
   * Recomputes the two derived media flags from the per-source ones.
   *
   * Night 2 is gated on "any two sources" and S07 gates Night 3 on
   * all four Day 3 beats. Deriving them means reading a source twice cannot
   * inflate the count, which an incrementing counter would allow.
   */
  refreshMedia() {
    const f = this.flags;
    const count = [f.read_paper_d2, f.read_bbs_d2, f.read_tv_d2].filter(Boolean).length;
    if (f.media_d2_count !== count) {
      f.media_d2_count = count;
      this.#emit('flag', { name: 'media_d2_count', value: count });
    }
    const final = f.read_tv_d3 && f.read_bbs_d3 && f.read_note_d3 && f.inspected_keys_d3;
    if (f.final_media_done !== final) {
      f.final_media_done = final;
      this.#emit('flag', { name: 'final_media_done', value: final });
    }
  }

  // --- Collection ---------------------------------------------------------
  has(cardId) {
    return this.collection.includes(cardId);
  }

  /** Adds cards, ignoring duplicates. Returns the ones actually new. */
  grant(...cardIds) {
    const added = [];
    for (const id of cardIds.flat()) {
      if (!CARDS[id]) throw new Error('unknown card: ' + id);
      if (this.collection.includes(id)) continue;
      this.collection.push(id);
      added.push(id);
    }
    if (added.length) this.#emit('collection', { added });
    return added;
  }

  setDeck(ids) {
    this.deck = [...ids];
    this.#emit('deck', { deck: this.deck });
  }

  /** A legal fallback deck, used when the player skips the builder. */
  autoDeck(size = 5) {
    return this.collection.slice(0, size);
  }

  // --- Persistence (debug + a future Continue) ----------------------------
  toJSON() {
    const { segment, flags, collection, deck, ending } = this;
    return { segment, flags, collection, deck, ending };
  }

  load(data) {
    Object.assign(this, blank(), data);
    this.#emit('reset');
  }
}

export const state = new GameState();
