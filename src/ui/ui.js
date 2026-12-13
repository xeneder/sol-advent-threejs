// Shared UI plumbing: the interaction prompt, screen fades, narrative title
// cards and the toast used for "New card acquired".

import { config } from '../core/config.js';
import { ui } from '../core/lang.js';

const el = (id) => document.getElementById(id);

export const dom = {
  reticle: el('reticle'),
  prompt: el('prompt'),
  promptLabel: el('prompt').querySelector('.label'),
  titles: el('titles'),
  titleText: el('titles').querySelector('.title-text'),
  modal: el('modal'),
  toast: el('toast'),
  loading: el('loading'),
};

// --- Reticle + prompt -------------------------------------------------------

export function setExploring(on) {
  dom.reticle.hidden = !on;
  if (!on) hidePrompt();
}

export function showPrompt(label) {
  dom.promptLabel.textContent = label;
  dom.prompt.hidden = false;
  dom.reticle.classList.add('hot');
}

export function hidePrompt() {
  dom.prompt.hidden = true;
  dom.reticle.classList.remove('hot');
}

// --- Fade -------------------------------------------------------------------

const fade = document.createElement('div');
fade.className = 'fade-black';
document.body.appendChild(fade);

const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fadeOut(ms = config.fadeMs) {
  fade.style.setProperty('--fade-ms', ms + 'ms');
  fade.classList.add('on');
  await raf();
  await sleep(ms);
}

export async function fadeIn(ms = config.fadeMs) {
  fade.style.setProperty('--fade-ms', ms + 'ms');
  fade.classList.remove('on');
  await sleep(ms);
}

// --- Loading plate ----------------------------------------------------------

// Long enough that a quick transition reads as a deliberate card rather than a
// flash of text. The screen is already black behind it, so this is time spent
// on something the player is meant to see, not time added to the wait.
const LOADING_MIN_MS = 350;
let loadingSince = 0;

/** Puts the ЗАГРУЗКА plate up and returns once it has actually been painted. */
export async function showLoading() {
  dom.loading.textContent = ui('U041');
  dom.loading.hidden = false;
  // A reflow between the two writes, or the browser coalesces them and the
  // fade never runs at all — the same trap `rise()` in ui/vn.js documents.
  void dom.loading.offsetWidth;
  dom.loading.classList.add('on');
  loadingSince = performance.now();
  // Two frames. Building a world blocks the main thread outright, so the plate
  // has to reach the compositor *before* the work starts or it never appears;
  // the fade itself is a compositor animation and keeps running through the
  // block, which is the whole reason this reads as "busy" rather than "hung".
  await raf();
}

/** Takes it down again, once the new scene has had a frame to draw. */
export async function hideLoading() {
  await raf();
  const left = LOADING_MIN_MS - (performance.now() - loadingSince);
  if (left > 0) await sleep(left);
  dom.loading.classList.remove('on');
  dom.loading.hidden = true;
}

/**
 * Runs `fn` — normally a synchronous world build — behind the plate.
 * Awaits a frame either side, so a blocking build never eats its own notice.
 */
export async function whileLoading(fn) {
  await showLoading();
  try {
    return await fn();
  } finally {
    await hideLoading();
  }
}

/** Runs `fn` behind a black screen. */
export async function throughBlack(fn, { out = config.fadeMs, hold = 260, in: inMs = config.fadeMs } = {}) {
  await fadeOut(out);
  await fn?.();
  await sleep(hold);
  await fadeIn(inMs);
}

// --- Narrative title cards --------------------------------------------------

/**
 * Shows one or more full-screen title lines (N001, N002, N018 ...).
 * Advances on click or key as well as on the timer, so nobody is stuck reading
 * a card they already finished.
 */
export async function showTitles(texts, { hold = config.titleHold } = {}) {
  const list = Array.isArray(texts) ? texts : [texts];
  dom.titles.hidden = false;
  for (const text of list) {
    dom.titleText.textContent = text;
    await raf();
    dom.titles.classList.add('on');
    await Promise.race([sleep(hold), nextInput()]);
    dom.titles.classList.remove('on');
    await sleep(600);
  }
  dom.titles.hidden = true;
}

/** Resolves on the next click, Space, Enter or E. */
export function nextInput() {
  return new Promise((resolve) => {
    const done = () => {
      removeEventListener('pointerdown', done);
      removeEventListener('keydown', onKey);
      resolve();
    };
    const onKey = (e) => {
      if (['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); done(); }
    };
    addEventListener('pointerdown', done);
    addEventListener('keydown', onKey);
  });
}

// --- Toast ------------------------------------------------------------------

let toastTimer = 0;
export function toast(text, ms = 2600) {
  dom.toast.textContent = text;
  dom.toast.hidden = false;
  requestAnimationFrame(() => dom.toast.classList.add('on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('on');
    setTimeout(() => { dom.toast.hidden = true; }, 320);
  }, ms);
}

export { sleep };
