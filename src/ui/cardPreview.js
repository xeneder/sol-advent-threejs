// Hover magnifier for card grids.
//
// A thumbnail small enough to fit twelve cards on screen is far too small to
// read Power, sign or flavour, so pointing at one shows it full size beside the
// grid. The preview draws from the cached face canvas, so it costs one blit and
// stays in step with a language change.

import { cardCanvas, FACE_W, FACE_H } from '../cards/faces.js';

const root = document.createElement('div');
root.id = 'card-preview';
const canvas = document.createElement('canvas');
canvas.width = FACE_W;
canvas.height = FACE_H;
root.appendChild(canvas);
document.body.appendChild(root);

const MARGIN = 14;

let current = null;

function draw(cardId) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(cardCanvas(cardId), 0, 0);
}

/** Accepts either a DOM element or a plain rect, so 3D cards can anchor too. */
function rectOf(anchor) {
  return anchor instanceof Element ? anchor.getBoundingClientRect() : anchor;
}

/**
 * Pins the preview to the screen edge away from `anchor`.
 *
 * Parking it at a fixed edge rather than next to the card means it never covers
 * the card being pointed at, and sweeping across a row reads every card in the
 * same spot instead of chasing the preview around.
 */
function place(anchor) {
  const card = rectOf(anchor);
  const box = root.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const toRight = card.left + card.width / 2 < vw / 2;
  const x = toRight ? vw - box.width - MARGIN : MARGIN;
  const y = Math.max(MARGIN, (vh - box.height) / 2);

  root.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

/**
 * @param {string} cardId
 * @param {Element | {left: number, width: number}} anchor
 *   what is being pointed at — a grid button, or the screen rect of a card on
 *   the 3D table. Only its horizontal centre is used, to pick a side.
 */
export function showCardPreview(cardId, anchor) {
  if (current === cardId && root.classList.contains('on')) {
    place(anchor);
    return;
  }
  current = cardId;
  draw(cardId);
  root.classList.add('on');
  // Placement needs the laid-out size, which only exists once it is visible.
  requestAnimationFrame(() => { if (current === cardId) place(anchor); });
}

export function hideCardPreview() {
  current = null;
  root.classList.remove('on');
}

/** Wires hover and keyboard focus on one grid button. */
export function attachCardPreview(button, cardId) {
  button.addEventListener('pointerenter', () => showCardPreview(cardId, button));
  button.addEventListener('focus', () => showCardPreview(cardId, button));
  button.addEventListener('pointerleave', hideCardPreview);
  button.addEventListener('blur', hideCardPreview);
}
