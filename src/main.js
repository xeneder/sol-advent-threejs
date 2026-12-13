import './styles.css';
import { Game } from './game.js';
import { seenLines } from './core/lang.js';

const canvas = document.getElementById('view');
const game = new Game(canvas);

// Handy from the WebView2 / browser console while iterating. `seenLines` rides
// along so narrative coverage can be inspected from there too.
globalThis.solAdvent = game;
game.seenLines = seenLines;

game.boot().catch((err) => {
  console.error('[sol-advent] boot failed', err);
  document.body.insertAdjacentHTML('beforeend',
    `<pre style="position:fixed;inset:2rem;z-index:9999;color:#c9a24a;background:#000;padding:1rem;overflow:auto;font-family:monospace">${String(err?.stack ?? err)}</pre>`);
});
