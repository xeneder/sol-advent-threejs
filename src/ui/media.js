// The media viewer.
//
// The television, the newspaper and the BBS are three
// *skins of one viewer*, not three panels. So there is one controller here and
// one block of markup; the skin decides how a line looks and whether the reader
// advances through the lines or sees them all at once.
//
// No text is ever baked into an image: the background is a style, the
// content comes from the Narrative table through line()/entry().

import { line, entry, speakerName, ui } from '../core/lang.js';

const root = document.getElementById('media');
const titleEl = root.querySelector('.md-title');
const bodyEl = root.querySelector('.md-body');
const nextEl = root.querySelector('.md-next');
const closeEl = root.querySelector('.md-close');
const flashEl = root.querySelector('.md-flash');

const ADVANCE_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'KeyE']);

/** Rows that read as narration rather than as something a source said. */
const ASIDE_SPEAKERS = new Set(['Система', 'Герой', 'SFX/Система', 'Неизвестно']);

/**
 * A newspaper is read at a glance; a broadcast and a terminal arrive a line at
 * a time. That is the only behavioural difference between the three skins.
 */
const PAGED = { tv: true, bbs: true, paper: false };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Panels need a visible cursor; the FPS controller takes it back on close. */
function cursorNeeded(needed) {
  document.dispatchEvent(new CustomEvent('ui:cursor', { detail: needed }));
}

/** Resolves on a click or on any of the advance keys. */
function nextInput() {
  return new Promise((resolve) => {
    const done = () => {
      removeEventListener('pointerdown', done);
      removeEventListener('keydown', onKey);
      resolve();
    };
    const onKey = (e) => {
      if (!ADVANCE_KEYS.has(e.code)) return;
      e.preventDefault();
      done();
    };
    addEventListener('pointerdown', done);
    addEventListener('keydown', onKey);
  });
}

/** Builds one line element, styled from the Narrative row rather than by hand. */
function lineElement(id, skin) {
  const row = entry(id);
  const text = line(id);
  const el = document.createElement('p');
  el.className = 'md-line';
  el.dataset.id = id;

  if (row?.kind === 'Заголовок') el.classList.add('headline');
  if (row && ASIDE_SPEAKERS.has(row.speaker)) el.classList.add('aside');
  // A sysop tombstone is the whole line in brackets; the BBS skin strikes it
  // through rather than pretending it is an ordinary post.
  if (/^\[.*]$/.test(text)) el.classList.add('deleted');

  // BBS posts are prefixed with the handle that wrote them. Handles are shown
  // verbatim by speakerName(), which is what the workbook stores for them.
  if (skin === 'bbs' && row && !ASIDE_SPEAKERS.has(row.speaker)) {
    el.dataset.from = speakerName(row.speaker) || row.speaker;
  }

  el.textContent = text;
  return el;
}

let current = null;

/**
 * Opens the viewer.
 *
 * @param {object} spec
 * @param {'tv'|'paper'|'bbs'} spec.skin
 * @param {string} spec.titleId  UI string ID for the header (U032/U033/U034)
 * @returns a controller: dial(), show(id), flash(id, ms), whiteout(), done(), close()
 */
export function openMedia({ skin, titleId }) {
  current?.close();

  root.className = 'screen ' + skin;
  root.hidden = false;
  titleEl.textContent = ui(titleId);
  bodyEl.replaceChildren();
  nextEl.textContent = '';
  closeEl.textContent = ui('U039');
  closeEl.hidden = true;
  flashEl.hidden = true;
  cursorNeeded(true);

  let open = true;

  const controller = {
    get skin() {
      return skin;
    },

    get open() {
      return open;
    },

    /** Adds one narrative line. Paged skins wait for the reader here. */
    async show(id) {
      if (!open) return;
      const el = lineElement(id, skin);
      bodyEl.append(el);
      bodyEl.scrollTop = bodyEl.scrollHeight;
      if (!PAGED[skin]) return;
      nextEl.textContent = '▼';
      await nextInput();
      nextEl.textContent = '';
    },

    /**
     * The modem, before the board.
     *
     * N041 makes this a scripted beat — "CONNECT 14400, node SUN//29 answers on
     * the second attempt" — so it is the terminal's own screen rather than a
     * new panel: same frame, same head, and the board's first line lands in the
     * same body the moment it clears. `seconds` is normally the length of the
     * handshake recording; the player can cut it short at any point, which
     * stops the sound with it.
     *
     * @param {object} spec
     * @param {number} spec.seconds  how long to hold if nobody presses anything
     * @param {() => void} [spec.onSkip]  called if they do
     */
    async dial({ seconds, onSkip }) {
      if (!open) return;
      const el = document.createElement('p');
      el.className = 'md-line dialling';
      el.textContent = ui('U044');
      bodyEl.append(el);
      nextEl.textContent = ui('U045');
      let skipped = false;
      await Promise.race([sleep(seconds * 1000), nextInput().then(() => { skipped = true; })]);
      if (skipped) onSkip?.();
      nextEl.textContent = '';
      el.remove();
    },

    /**
     * A single-frame break-in (N009, and the Day 3 cut-off). Held for `ms` and
     * gone: the player is not meant to be able to read it.
     */
    async flash(id, ms) {
      if (!open) return;
      flashEl.textContent = line(id);
      flashEl.hidden = false;
      await sleep(ms);
      flashEl.hidden = true;
    },

    /** Day 3: the picture collapses to a white circle. */
    async whiteout(ms = 1200) {
      // `ms` is normally the length of the sound that goes with it; see
      // watchTV() in game.js.
      if (!open) return;
      root.classList.add('whiteout');
      await sleep(ms);
    },

    /** Shows Close and resolves once the reader is finished. */
    async done() {
      if (!open) return;
      nextEl.textContent = '';
      closeEl.hidden = false;
      await Promise.race([
        nextInput(),
        new Promise((resolve) => closeEl.addEventListener('click', resolve, { once: true })),
      ]);
      controller.close();
    },

    close() {
      if (!open) return;
      open = false;
      if (current === controller) current = null;
      root.hidden = true;
      root.classList.remove('whiteout');
      flashEl.hidden = true;
      bodyEl.replaceChildren();
      cursorNeeded(false);
    },
  };

  current = controller;
  return controller;
}

/** Force the viewer shut, e.g. when a segment restarts under it. */
export function closeMedia() {
  current?.close();
}
