// Every player-visible string comes from the workbook tables through here.
// Nothing in the game may hard-code Russian or English prose.

import narrative from '../data/narrative.json';
import uiStrings from '../data/ui.json';
import { settings, saveSettings } from './config.js';
import { SPEAKER } from './speakers.js';

const listeners = new Set();

export function getLang() {
  return settings.lang;
}

export function setLang(lang) {
  if (lang !== 'ru' && lang !== 'en') return;
  settings.lang = lang;
  saveSettings();
  document.documentElement.lang = lang;
  for (const fn of listeners) fn(lang);
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Every narrative ID this session has actually put on screen.
 *
 * The only way to prove a line is reachable is to watch it play: diffing this
 * against the narrative data after a playthrough shows any beat that was
 * never hooked into a scene.
 */
export const seenLines = new Set();

/** Narrative line by ID, e.g. line('N014'). */
export function line(id) {
  const row = narrative[id];
  if (!row) {
    console.warn('[lang] missing narrative id', id);
    return id;
  }
  seenLines.add(id);
  return row[settings.lang] || row.ru;
}

/** The full narrative row (speaker, kind, note ...) for the VN layer. */
export function entry(id) {
  const row = narrative[id];
  if (!row) console.warn('[lang] missing narrative id', id);
  return row;
}

/** UI string by ID, e.g. ui('U008') -> "Ждать заката". */
export function ui(id) {
  const row = uiStrings[id];
  if (!row) {
    console.warn('[lang] missing ui id', id);
    return id;
  }
  return row[settings.lang] || row.ru;
}

/** Picks the localised half of any { ru, en } pair from the data tables. */
export function pick(pair) {
  if (!pair) return '';
  return pair[settings.lang] ?? pair.ru ?? '';
}

/**
 * Speaker names are authored in the narrative data in Russian only.
 *
 * Both this map and the portrait map are keyed on a display string, and
 * `speakerName`'s fallback below is designed to swallow a key that stops
 * matching — which is why the keys come from `core/speakers.js`.
 */
export const SPEAKERS = {
  [SPEAKER.hero]: { ru: '', en: '' },                // the hero speaks unnamed
  [SPEAKER.system]: { ru: '', en: '' },
  [SPEAKER.anchor]: { ru: 'ВЕДУЩАЯ', en: 'ANCHOR' },
  [SPEAKER.gatekeeper]: { ru: 'ПРИВРАТНИК', en: 'GATEKEEPER' },
  [SPEAKER.archivist]: { ru: 'АРХИВИСТ', en: 'ARCHIVIST' },
  [SPEAKER.counter]: { ru: 'СЧЁТЧИК', en: 'COUNTER' },
  [SPEAKER.apostate]: { ru: 'ОТСТУПНИЦА', en: 'APOSTATE' },
  [SPEAKER.dealer]: { ru: 'ДИЛЕР', en: 'DEALER' },
  [SPEAKER.note]: { ru: 'ЗАПИСКА', en: 'NOTE' },
  [SPEAKER.newspaper]: { ru: 'ГАЗЕТА', en: 'NEWSPAPER' },
  [SPEAKER.unknown]: { ru: '', en: '' },
  [SPEAKER.sfx]: { ru: '', en: '' },
};

/** Display name for a Narrative row's speaker column ('' = unattributed). */
export function speakerName(speaker) {
  const known = SPEAKERS[speaker];
  if (known) return pick(known);
  return speaker; // BBS handles like "heliograph93" are shown verbatim
}

// Guarded so the module can also be imported outside a browser, where there
// is no document. Everything above it is data and pure functions.
if (typeof document !== 'undefined') document.documentElement.lang = settings.lang;
