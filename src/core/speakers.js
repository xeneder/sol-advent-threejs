// The cast, as the narrative data spells it.
//
// The speaker column is a Russian display string, and
// three things are keyed on it: the name plate over a line (`core/lang.js`),
// the portrait behind it and the per-segment warm list (`ui/portraits.js`).
// Those strings used to be written out eight times across the two files, so
// renaming a character meant eight edits — and missing
// any of them was **silent**, because both maps have a designed fallback for a
// key that does not match. `speakerName` returns the string verbatim, which is
// there so a BBS handle like `heliograph93` shows as itself, and `portraitFor`
// returns null, which is how the VN is told a line has no face.
//
// Отступник became Отступница and both fallbacks caught it: she went on talking
// with no portrait and, in the English build, with a Cyrillic name over every
// line of her scene. Nothing errored and nothing failed.
//
// So the strings live here once. A rename is one line.
//
// Deliberately free of imports, so it can be loaded on its own: everything
// else in `core/` reaches either the JSON data or the DOM.

export const SPEAKER = {
  hero: 'Герой',
  system: 'Система',
  anchor: 'Ведущая',
  gatekeeper: 'Привратник',
  archivist: 'Архивист',
  counter: 'Счётчик',
  apostate: 'Отступница',
  dealer: 'Дилер',
  note: 'Записка',
  newspaper: 'Газета',
  unknown: 'Неизвестно',
  sfx: 'SFX/Система',
};

/** The five who have a face and a name plate. */
export const KEEPERS = [
  SPEAKER.gatekeeper,
  SPEAKER.archivist,
  SPEAKER.counter,
  SPEAKER.apostate,
  SPEAKER.dealer,
];
