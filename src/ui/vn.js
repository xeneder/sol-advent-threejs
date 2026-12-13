// The visual-novel panel.
//
// One portrait, a name, a line, and Next. No answer choices, no lip sync.
// Lines are addressed by Narrative ID and never written inline.

import { line, entry, speakerName } from '../core/lang.js';
import { portraitFor, preloadPortraits, isModelPortrait, sheetForModel } from './portraits.js';
import { portrait3d } from './portrait3d.js';

const root = document.getElementById('vn');
const portraitEl = root.querySelector('.vn-portrait');
const nameEl = root.querySelector('.vn-name');
const lineEl = root.querySelector('.vn-line');
const nextEl = root.querySelector('.vn-next');

const CHARS_PER_SECOND = 68;

// How long a model portrait gestures over her own line: as long as it would
// take to *say*, not to type. The typewriter runs at 68 characters a second
// and a person speaks at about 15, so timing the talk clip to the typing gave
// her a twitch of the hands per line and never a whole gesture. Clamped so a
// one-word line still gets one beat and a paragraph does not run on forever.
const SPEECH_CPS = 15;
const talkMs = (text) => Math.min(9000, Math.max(1500, 400 + (text.length / SPEECH_CPS) * 1000));

// Long enough to tell "the panel closed and a match happened" from "two say()
// calls in a row", which is the only distinction the entrance animation needs.
// Consecutive awaits resolve inside a frame or two; a deck build is seconds.
const REENTRY_MS = 300;

/** Rows whose speaker is the hero or the game itself read as inner monologue. */
const ASIDE_SPEAKERS = new Set(['Герой', 'Система', 'SFX/Система', 'Неизвестно']);

const ADVANCE_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'KeyE']);

/** Types `text` into the line element; `onDone` fires when it is fully shown. */
function startTyping(text, onDone) {
  lineEl.textContent = '';
  let stopped = false;

  const total = text.length;
  const start = performance.now();
  const step = (now) => {
    if (stopped) return;
    const shown = Math.min(total, Math.floor(((now - start) / 1000) * CHARS_PER_SECOND));
    lineEl.textContent = text.slice(0, shown);
    if (shown >= total) { stopped = true; onDone(); return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);

  return {
    get done() { return stopped; },
    finish() {
      if (stopped) return;
      stopped = true;
      lineEl.textContent = text;
      onDone();
    },
  };
}

/**
 * Shows one line and returns when the player has moved past it.
 * The first press completes the typing; the next one advances.
 */
function showLine(text) {
  return new Promise((resolve) => {
    const markDone = () => nextEl.classList.add('on');
    const typer = startTyping(text, markDone);

    const cleanup = () => {
      removeEventListener('pointerdown', onInput);
      removeEventListener('keydown', onKey);
    };
    const onInput = () => {
      if (!typer.done) { typer.finish(); return; }
      cleanup();
      resolve();
    };
    const onKey = (e) => {
      if (!ADVANCE_KEYS.has(e.code)) return;
      e.preventDefault();
      onInput();
    };

    nextEl.classList.remove('on');
    nextEl.textContent = '▼';
    addEventListener('pointerdown', onInput);
    addEventListener('keydown', onKey);
  });
}

/** The portrait currently on the element, so a repeat speaker does not reload. */
let shown = null;
/** When the panel last closed. See REENTRY_MS. */
let hiddenAt = -Infinity;

/**
 * Plays the entrance: up from below, through transparency, ease-in-out.
 *
 * Restarting a CSS transition means taking the class off, forcing the layout to
 * settle at the start value, and putting it back — without the reflow the
 * browser coalesces both writes and nothing moves at all.
 */
function rise() {
  portraitEl.classList.remove('on', 'listening');
  void portraitEl.offsetWidth;
  portraitEl.classList.add('on');
}

export const vn = {
  get open() {
    return !root.hidden;
  },

  /**
   * @param {string|null} url portrait image, or null for a bare panel
   * @param {boolean} [animate] replay the rise from below rather than cutting
   */
  setPortrait(url, animate = true) {
    if (!url) {
      shown = null;
      portraitEl.classList.remove('on', 'listening', 'model');
      portraitEl.style.backgroundImage = '';
      portrait3d.unmount();
      return;
    }
    if (url === shown && portraitEl.classList.contains('on') && !animate) return;
    if (url !== shown) {
      // A model stands in the middle of the frame, a sheet at the left.
      portraitEl.classList.toggle('model', isModelPortrait(url));
      if (isModelPortrait(url)) {
        // The sheet goes up first and the model replaces it once it is
        // parsed — normally already, `runSegment` warms it — so a slow or
        // failed load is a painted face rather than an empty frame.
        portraitEl.style.backgroundImage = `url("${sheetForModel(url)}")`;
        const want = url;
        portrait3d.mount(portraitEl, url).then((ok) => {
          if (ok && shown === want) portraitEl.style.backgroundImage = '';
        });
      } else {
        portrait3d.unmount();
        portraitEl.style.backgroundImage = `url("${url}")`;
      }
    }
    shown = url;
    if (animate) rise();
    else portraitEl.classList.add('on');
  },

  /**
   * Plays a sequence of narrative lines, waiting for the player between each.
   * @param {string[]} ids narrative IDs, e.g. ['N020', 'N021']
   * @param {{faceless?: boolean}} [opts] `faceless` plays the rows with nobody
   *   on screen. The speaker column is normally the whole truth about who is
   *   standing there, and it stays that way — but a row whose speaker wrote a
   *   *document* is not a row he is present for. The Dealer's note is his
   *   words on a piece of paper under the door, and putting him behind it made
   *   the player read a note from a man who was in the room.
   */
  async say(ids, opts = {}) {
    // The panel closing between two consecutive say() calls is not the scene
    // ending — it is one await resolving into the next. Sliding the portrait
    // out and back in across that gap is a hiccup nobody asked for, so the
    // entrance only replays when the panel has actually been away.
    const away = performance.now() - hiddenAt > REENTRY_MS;

    // A keeper stays on screen while the hero answers, which is what makes the
    // panel read as a conversation — but only inside the conversation he is in.
    // `shown` is module state and outlives the scene, so the Gatekeeper was
    // still standing there, dimmed, over every drawer and poster the player
    // inspected for the rest of the game. A sequence that opens the panel after
    // it has actually been away *and* has no keeper in it is not that
    // conversation continuing: it is a new one nobody is attending.
    const rows = ids.map((id) => entry(id));
    const faces = opts.faceless
      ? rows.map(() => null)
      : rows.map((row) => (row ? portraitFor(row.speaker) : null));
    // Faceless clears whoever is up regardless of `away`: the panel not having
    // been away means the last speaker is still standing there, which is
    // exactly the thing this is for.
    if (opts.faceless || (away && !faces.some(Boolean))) this.setPortrait(null);

    // The rise is 460 ms of CSS and the sheet behind it is up to 97 KB of
    // lossless alpha. Asking for the decode now rather than on the frame that
    // paints it is the difference between a keeper standing up and a keeper
    // fading in a beat late; `runSegment` has usually warmed these already.
    const wanted = faces.filter(Boolean);
    if (wanted.length) preloadPortraits([...new Set(wanted)]);

    root.hidden = false;
    let first = true;

    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const row = rows[i];
      const speaker = row ? speakerName(row.speaker) : '';
      nameEl.textContent = speaker;
      nameEl.classList.toggle('hero', !speaker);
      lineEl.classList.toggle('aside', !!row && ASIDE_SPEAKERS.has(row.speaker));

      // Whoever is speaking stands up; whoever is being spoken to stays on
      // screen and drops back. The hero has no portrait, so his lines leave
      // the keeper standing there listening rather than blanking the frame.
      //
      // The listening class goes on in the same tick as the entrance, never
      // after it: two writes with no reflow between them give the transition
      // one target, where re-playing the rise first and dimming afterwards
      // makes the portrait stand up and then visibly settle back down.
      const face = faces[i];
      const entering = first && away;
      if (face) this.setPortrait(face, face !== shown || entering);
      else if (shown && entering) rise();
      portraitEl.classList.toggle('listening', !!shown && !face);
      first = false;

      // A model gestures while her own line is being written out and goes
      // back to folded hands for anybody else's.
      const text = line(id);
      const speaking = !!face && isModelPortrait(face);
      portrait3d.setTalking(speaking);
      const rest = speaking ? setTimeout(() => portrait3d.setTalking(false), talkMs(text)) : 0;
      await showLine(text);
      clearTimeout(rest);
      portrait3d.setTalking(false);
    }
    root.hidden = true;
    hiddenAt = performance.now();
  },

  hide() {
    root.hidden = true;
    hiddenAt = performance.now();
  },
};
