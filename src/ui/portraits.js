// Which face belongs to which speaker.
//
// Keyed on the Narrative table's speaker column, because that column is already
// what the VN reads to put a name over the line. A scene does not have to
// declare who is on screen when the row it is playing says so, and the map
// cannot drift out of step with the name plate the way a per-scene call would.
//
// The five keepers have portraits. Everyone else — the hero, the anchor on the
// television, a BBS handle — does not, and `portraitFor` returning null is how
// the VN knows to leave whoever is on screen where they are.

import { SPEAKER } from '../core/speakers.js';

const DIR = '/assets/portraits';

export const BY_SPEAKER = {
  [SPEAKER.gatekeeper]: `${DIR}/gatekeeper.webp`,
  [SPEAKER.archivist]: `${DIR}/archivist.webp`,
  [SPEAKER.counter]: `${DIR}/counter.webp`,
  [SPEAKER.apostate]: `${DIR}/apostate.webp`,
  [SPEAKER.dealer]: `${DIR}/dealer.webp`,
};

/**
 * Keepers who stand on screen as a rigged model (`ui/portrait3d.js`) instead of
 * a painted sheet. Their sheet stays in `BY_SPEAKER` as the fallback: a model
 * that will not load, or a machine with no second WebGL context, still gets
 * the face, only not the moving one.
 */
export const MODEL_BY_SPEAKER = {
  [SPEAKER.apostate]: '/assets/portraits-3d/apostate.glb',
};

/** @returns {boolean} whether a portrait URL is a model rather than an image. */
export function isModelPortrait(url) {
  return typeof url === 'string' && url.endsWith('.glb');
}

/** @returns {string|null} the painted sheet behind a model URL. */
export function sheetForModel(url) {
  const speaker = Object.keys(MODEL_BY_SPEAKER).find((k) => MODEL_BY_SPEAKER[k] === url);
  return speaker ? BY_SPEAKER[speaker] ?? null : null;
}

/** @returns {string|null} the portrait URL for a Narrative speaker, if it has one. */
export function portraitFor(speaker) {
  return MODEL_BY_SPEAKER[speaker] ?? BY_SPEAKER[speaker] ?? null;
}

/** Every portrait URL, so a caller can warm them before a scene opens. */
export const ALL_PORTRAITS = Object.keys(BY_SPEAKER).map(portraitFor);

/**
 * Who can walk on screen during each segment, per the Game Flow table.
 *
 * A night is one walk with several stops, so S04 lists all three of Night 2's
 * keepers rather than only the Archivist: the player reaches the Counter and
 * the Apostate without another world transition, and the segment advances
 * inside a keeper's own scene. The days list nobody — the hero and the
 * television have no faces.
 */
const BY_SEGMENT = {
  S01: [],
  S02: [SPEAKER.gatekeeper],
  S03: [],
  S04: [SPEAKER.archivist, SPEAKER.counter, SPEAKER.apostate],
  S05: [SPEAKER.counter, SPEAKER.apostate],
  S06: [SPEAKER.apostate],
  S07: [],
  S08: [SPEAKER.dealer],
  END: [SPEAKER.dealer],
};

/** @returns {string[]} the portraits a segment can put on screen. */
export function portraitsForSegment(segment) {
  return (BY_SEGMENT[segment] ?? []).map(portraitFor);
}

// Warmed once per URL per session. The element is never added to the document:
// holding the decoded HTMLImageElement is what keeps the bitmap alive, and the
// CSS `background-image` the VN sets afterwards resolves to the same entry.
const warmed = new Map();

/**
 * Fetches and *decodes* portraits ahead of the scene that needs them.
 *
 * `img.src` alone only starts the request; the decode happens on the frame that
 * first paints the image, which here is frame one of the rise. That put a
 * keeper's entrance on screen as an empty gradient for the first few hundred
 * milliseconds — worst on the Gatekeeper, who is the largest sheet (650x900,
 * 97 KB lossless alpha) and the first face the game ever shows.
 *
 * Never rejects: a portrait that fails to load is a missing face, not a broken
 * scene, and the failed request is already logged by the browser.
 */
export function preloadPortraits(urls = ALL_PORTRAITS) {
  return Promise.all(urls.map((url) => {
    let job = warmed.get(url);
    if (!job && isModelPortrait(url)) {
      // Loaded on demand rather than imported, so the model renderer stays out
      // of this module's graph until a model portrait is actually wanted.
      job = import('./portrait3d.js').then((m) => m.preloadModel(url));
      warmed.set(url, job);
    }
    if (!job) {
      const img = new Image();
      img.src = url;
      job = img.decode().then(() => img).catch(() => null);
      warmed.set(url, job);
    }
    return job;
  }));
}
