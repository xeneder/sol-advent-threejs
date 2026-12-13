// Getting a link out of the game and into the player's browser.
//
// The exe is a page in a box: no address bar, no back button, no tabs. A link
// followed *inside* that WebView navigates the game away from itself and there
// is no way back short of restarting it, so on the desktop the URL is handed to
// the operating system through the shell instead. That is the same reason the
// save is a command — see `core/save.js` and `src-tauri/src/main.rs`, which is
// the whole of what the shell does.
//
// In a browser none of that applies: the anchor's own `target="_blank"` is
// already right, so this reports that it did nothing and the click is left
// alone.
//
// The address is written twice, here and in `main.rs`, and deliberately not
// passed from one to the other. A command that opens whatever string the page
// hands it is a far larger thing than one credit link, and the page is the part
// an injection reaches first. The copy here is only ever an `href`.

export const JAM_URL = 'https://gamin.me/compos/gaminator/29';

/** The Tauri IPC, or null in a browser. `withGlobalTauri` puts it on window. */
function ipc() {
  return typeof window !== 'undefined' ? (window.__TAURI__?.core ?? null) : null;
}

/**
 * Opens the jam page the way this build can.
 *
 * @returns {boolean} true if it was handled here and the click should be
 *   cancelled; false to let the browser follow the href as usual.
 */
export function openJamPage() {
  const core = ipc();
  if (!core) return false;
  // Never throws: a credit link that cannot open is not worth an error, and
  // `#modal` is mid-click when this runs.
  core.invoke('open_jam_page').catch(() => {});
  return true;
}
