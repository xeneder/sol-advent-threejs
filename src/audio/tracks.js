// The music tracks, and what each one is for.
//
// The only place a music filename appears. Each track ships in
// public/assets/music/ named after its id rather than after its source file.
//
// Eight loops, 16–40 s each. There is no track for the title screen: it is
// silent on purpose, and `music.stop()` is what puts it back that way.

/** id -> the basename of its source file, without the extension. */
export const TRACKS = {
  night1: 'sol-advent-night-01',
  night2: 'sol-advent-night-02',
  night3: 'sol-advent-night-03',
  duel: 'sol-advent-fight-minor',
  final: 'sol-advent-fight-major',
  advent: 'sol-adevnt-the-guest',   // sic — the source file's own spelling
  longNight: 'sol-advent-its-over',
  sunrise: 'sol-advent-void',
};

/**
 * The music belongs to Port Orin. **The flat is silent** — the three day
 * segments have no theme at all. So the three tracks are named for exactly
 * what they score: `night1` is Night 1 and nothing else.
 *
 * `null` here is a segment with no theme, not a segment nobody has got to yet.
 * Every segment is listed on purpose: a *missing* key would be an oversight
 * and reads identically to silence.
 *
 * A night is one walk with several stops, so all three of Night 2 share a
 * track and `music.play()` on the track already running is a no-op — the theme
 * does not restart at each keeper's door.
 */
export const SEGMENT_TRACK = {
  S01: null, S02: 'night1',
  S03: null, S04: 'night2', S05: 'night2', S06: 'night2',
  S07: null, S08: 'night3',
};

/** The four keepers share one match theme; the Dealer's is his own. */
export const MATCH_TRACK = {
  O01: 'duel', O02: 'duel', O03: 'duel', O04: 'duel',
  O05: 'final',
};

/** The final result picks the ending, and the ending picks the track. */
export const ENDING_TRACK = { A: 'advent', B: 'longNight', C: 'sunrise' };

/**
 * What each segment fetches and decodes when it opens.
 *
 * The days do the fetching. Each of them is silent and each of them is the
 * quiet stretch in front of a night, so S01 warms Night 1, S03 warms Night 2
 * and S07 warms the whole of Night 3 — the last is 1.9 MB and Day 3 is where
 * the player reads four media sources, which is the longest stretch left in the
 * game. Nothing is pulled on the frame it is needed.
 *
 * Written out per segment rather than derived, because the lookahead is not
 * uniform: a night reaches its match without another transition, and Night 3
 * reaches all three endings without one either — the Dealer's match decides the
 * ending inside S08.
 */
const WARM = {
  S01: ['night1'],                                            // Day 1 has no match
  S02: ['night1', 'duel'],
  S03: ['night2', 'duel'],
  S04: ['night2', 'duel'],
  S05: ['night2', 'duel'],
  S06: ['night2', 'duel'],
  S07: ['night3', 'final', 'advent', 'longNight', 'sunrise'],
  S08: ['night3', 'final', 'advent', 'longNight', 'sunrise'],
  END: ['advent', 'longNight', 'sunrise'],
};

/** @returns {string[]} the track ids a segment should have decoded before it starts. */
export function warmSetFor(segment) {
  return WARM[segment] ?? [];
}

/** Every segment `warmSetFor` knows about. */
export const WARMED_SEGMENTS = Object.keys(WARM);
