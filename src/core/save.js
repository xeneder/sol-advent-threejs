// The save, and it is one number.
//
// Saves were out of scope and the game was built without one, so this is
// deliberately the smallest thing that can be called a save: the day the player
// is on, 1, 2 or 3. Loading starts that day from its morning with everything
// the story would have handed over by then — the same route `debugJump` takes.
// Nothing else is kept: not the deck, not which keepers have been met inside a
// night, not the hour. A day is the unit the player thinks in and it is the
// unit that survives.
//
// In the exe it is `save.json` in the app data directory, written by the two
// commands in `src-tauri/src/main.rs`. In a browser there is no such directory,
// so it falls back to localStorage and the dev build saves too.

const KEY = 'sol-advent-day';

/** The Tauri IPC, or null in a browser. `withGlobalTauri` puts it on window. */
function ipc() {
  return typeof window !== 'undefined' ? (window.__TAURI__?.core ?? null) : null;
}

/** Writes the day. Never throws: a save that cannot be written is not fatal. */
export async function saveDay(day) {
  if (!(day >= 1 && day <= 3)) return;
  const core = ipc();
  if (core) {
    try { await core.invoke('save_day', { day }); return; } catch { /* fall through */ }
  }
  try { localStorage.setItem(KEY, String(day)); } catch { /* private mode */ }
}

/** The saved day, or null if there is none. */
export async function loadDay() {
  const core = ipc();
  if (core) {
    try {
      const day = await core.invoke('load_day');
      if (day >= 1 && day <= 3) return day;
    } catch { /* fall through to the browser store */ }
  }
  try {
    const day = Number(localStorage.getItem(KEY));
    return day >= 1 && day <= 3 ? day : null;
  } catch {
    return null;
  }
}
