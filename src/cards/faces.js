// Card faces are composited at runtime: frame art + illustration + engine text.
// No card text is baked into an image, because the
// same card has to read in Russian and English.
//
// The slot rectangles below were measured off the authored frames; all three
// affinity frames share the same layout in normalised coordinates.

import * as THREE from 'three';
import { CARDS } from '../core/state.js';
import { getLang, pick } from '../core/lang.js';

export const FACE_W = 504;
export const FACE_H = 704;                    // 630:880, the authored frame ratio
export const CARD_ASPECT = FACE_W / FACE_H;

const SLOTS = {
  art: { x: 0.0975, y: 0.1508, w: 0.8042, h: 0.4311 },
  flavor: { x: 0.0975, y: 0.6229, w: 0.8042, h: 0.3376 },
  name: { x: 0.170, y: 0.037, w: 0.663, h: 0.075 },
  power: { cx: 0.9045, cy: 0.0745, r: 0.050 },
};

const INK = '#2b2219';
const INK_SOFT = '#4a3b2c';

const FRAME_URL = {
  dawn: '/assets/cards/frames/front-dawn.webp',
  zenith: '/assets/cards/frames/front-zenith.webp',
  dusk: '/assets/cards/frames/front-dusk.webp',
};
const BACK_URL = '/assets/cards/frames/back.webp';

const PHASE_ICON_URL = {
  dawn: '/assets/ui/phase-dawn.webp',
  zenith: '/assets/ui/phase-zenith.webp',
  dusk: '/assets/ui/phase-dusk.webp',
};

/**
 * Corner radius, as a fraction of card width.
 *
 * A poker card is 63 mm wide with a 3.5 mm corner, so ~5.5% — the same
 * proportion trading cards of the period used.
 */
const CORNER = 0.055;

const images = new Map();
let ready = null;

function loadImage(url) {
  if (images.has(url)) return images.get(url);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('failed to load ' + url));
    img.src = url;
  });
  images.set(url, p);
  return p;
}

/** Loads every frame, illustration and font the card renderer needs. */
export function preloadCards() {
  if (ready) return ready;
  const urls = [
    ...Object.values(FRAME_URL),
    ...Object.values(PHASE_ICON_URL),
    BACK_URL,
    ...Object.values(CARDS).map((c) => `/assets/cards/arts/${c.art}.webp`),
  ];
  ready = Promise.all([
    ...urls.map(loadImage),
    document.fonts.load('700 40px Cinzel'),
    document.fonts.load('italic 400 22px "EB Garamond"'),
    document.fonts.load('400 22px "EB Garamond"'),
    document.fonts.load('700 22px "EB Garamond"'),
  ]);
  return ready;
}

// --- Text helpers -----------------------------------------------------------

/** Largest font size at or below `max` that fits `text` into `maxWidth`. */
function fitText(ctx, text, maxWidth, max, min, fontFor) {
  for (let size = max; size >= min; size -= 1) {
    ctx.font = fontFor(size);
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  return min;
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? current + ' ' + word : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// --- Face rendering ---------------------------------------------------------

/** Clips whatever follows to the card silhouette, corners included. */
function clipToCard(ctx, W, H) {
  const r = W * CORNER;
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, r);
  ctx.clip();
}

function drawFace(canvas, card, lang) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  clipToCard(ctx, W, H);
  ctx.imageSmoothingQuality = 'high';

  // The frame goes down first: its art well is painted, not transparent, so an
  // illustration drawn underneath would simply be covered up.
  const frameImg = imageOf(FRAME_URL[card.affinity]);
  if (frameImg) ctx.drawImage(frameImg, 0, 0, W, H);

  // Illustration, inset by a hair so the well's printed bevel survives.
  const art = imageOf(`/assets/cards/arts/${card.art}.webp`);
  if (art) {
    const s = SLOTS.art;
    const inset = W * 0.006;
    const x = s.x * W + inset;
    const y = s.y * H + inset;
    const slotW = s.w * W - inset * 2;
    const slotH = s.h * H - inset * 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, slotW, slotH);
    ctx.clip();
    // "cover" the slot without distorting the illustration
    const scale = Math.max(slotW / art.width, slotH / art.height);
    const dw = art.width * scale;
    const dh = art.height * scale;
    ctx.drawImage(art, x + (slotW - dw) / 2, y + (slotH - dh) / 2, dw, dh);
    ctx.restore();
  }

  // --- Name plate: Cinzel Bold, tracked out, auto-shrunk to fit ------------
  const name = pick(card.name).toUpperCase();
  const n = SLOTS.name;
  const nameMax = n.w * W * 0.94;
  ctx.letterSpacing = `${Math.round(W * 0.004)}px`;
  const nameSize = fitText(ctx, name, nameMax, Math.round(H * 0.036), Math.round(H * 0.019),
    (s) => `700 ${s}px Cinzel, serif`);
  ctx.font = `700 ${nameSize}px Cinzel, serif`;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, (n.x + n.w / 2) * W, (n.y + n.h / 2) * H + H * 0.002);
  ctx.letterSpacing = '0px';

  // --- Power, in the empty disc at the top right --------------------------
  const p = SLOTS.power;
  ctx.font = `700 ${Math.round(H * 0.052)}px Cinzel, serif`;
  ctx.fillStyle = INK;
  ctx.fillText(String(card.power), p.cx * W, p.cy * H + H * 0.003);

  // --- Flavour, italic, centred in the lower panel ------------------------
  const f = SLOTS.flavor;
  const padX = f.w * W * 0.075;
  const maxLineW = f.w * W - padX * 2;
  let flavorSize = Math.round(H * 0.040);
  let lines = [];
  for (; flavorSize >= Math.round(H * 0.019); flavorSize -= 1) {
    ctx.font = `italic 400 ${flavorSize}px "EB Garamond", serif`;
    lines = wrap(ctx, pick(card.flavor), maxLineW);
    if (lines.length * flavorSize * 1.32 <= f.h * H * 0.82) break;
  }
  ctx.font = `italic 400 ${flavorSize}px "EB Garamond", serif`;
  ctx.fillStyle = INK_SOFT;
  const lh = flavorSize * 1.32;
  const startY = (f.y + f.h / 2) * H - ((lines.length - 1) * lh) / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], (f.x + f.w / 2) * W, startY + i * lh);
  }

  ctx.restore();
  canvas.dataset.lang = lang;
  return canvas;
}

/** Synchronous image accessor; only valid after preloadCards() resolves. */
const resolved = new Map();
function imageOf(url) {
  return resolved.get(url) ?? null;
}

export async function initCardFaces() {
  await preloadCards();
  for (const [url, promise] of images) resolved.set(url, await promise);
}

// --- Public cache -----------------------------------------------------------

const faceCache = new Map();     // cardId -> { canvas, texture, lang }

function faceFor(cardId) {
  const card = CARDS[cardId];
  if (!card) throw new Error('unknown card: ' + cardId);
  const lang = getLang();
  let hit = faceCache.get(cardId);
  if (hit && hit.lang === lang) return hit;

  const canvas = hit?.canvas ?? Object.assign(document.createElement('canvas'), { width: FACE_W, height: FACE_H });
  drawFace(canvas, card, lang);

  if (hit) {
    hit.lang = lang;
    hit.texture.needsUpdate = true;
    return hit;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  hit = { canvas, texture, lang };
  faceCache.set(cardId, hit);
  return hit;
}

export function cardCanvas(cardId) {
  return faceFor(cardId).canvas;
}

export function cardTexture(cardId) {
  return faceFor(cardId).texture;
}

/** A data URL for DOM use (deck builder thumbnails). */
export function cardDataURL(cardId) {
  return faceFor(cardId).canvas.toDataURL('image/webp', 0.9);
}

let backCanvas = null;

/**
 * The card back, drawn through the same rounded clip as the faces so a
 * face-down card has the same silhouette as a face-up one.
 *
 * One canvas serves both the 3D texture and the DOM: the collection shows an
 * unowned card as its back, and drawing a second copy for that would put two
 * versions of the same silhouette in the build.
 */
export function cardBackCanvas() {
  if (!backCanvas) {
    backCanvas = Object.assign(document.createElement('canvas'), { width: FACE_W, height: FACE_H });
    const ctx = backCanvas.getContext('2d');
    ctx.save();
    clipToCard(ctx, FACE_W, FACE_H);
    const img = imageOf(BACK_URL);
    if (img) ctx.drawImage(img, 0, 0, FACE_W, FACE_H);
    ctx.restore();
  }
  return backCanvas;
}

/**
 * A fresh copy of the back, for the DOM.
 *
 * The master canvas is owned by the 3D texture and by whatever element it was
 * last appended to, and a DOM node can only be in one place — a grid of locked
 * slots needs one canvas each.
 */
export function cardBackThumb() {
  const canvas = Object.assign(document.createElement('canvas'), { width: FACE_W, height: FACE_H });
  canvas.getContext('2d').drawImage(cardBackCanvas(), 0, 0);
  return canvas;
}

let backTexture = null;
export function cardBackTexture() {
  if (!backTexture) {
    backTexture = new THREE.CanvasTexture(cardBackCanvas());
    backTexture.colorSpace = THREE.SRGBColorSpace;
    backTexture.minFilter = THREE.LinearMipmapLinearFilter;
    backTexture.magFilter = THREE.LinearFilter;
  }
  return backTexture;
}

/** The white phase glyph, ready to be tinted by whoever draws it. */
export function phaseIcon(phase) {
  return imageOf(PHASE_ICON_URL[phase]);
}

export const PHASE_ICON_SRC = PHASE_ICON_URL;

/** Drops cached faces so the next request re-renders in the new language. */
export function invalidateFaces() {
  for (const entry of faceCache.values()) entry.lang = null;
}
