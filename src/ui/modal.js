// Full-screen panels: the title screen, the pause/settings menu, the collection
// viewer and the deck builder.

import { ui, line, getLang, setLang, pick } from '../core/lang.js';
import { settings, saveSettings, config } from '../core/config.js';
import { CARDS, ALL_CARDS } from '../core/state.js';
import { cardCanvas, cardBackThumb, invalidateFaces } from '../cards/faces.js';
import { attachCardPreview, hideCardPreview } from './cardPreview.js';
import { setBusEnabled } from '../audio/context.js';
import { openJamPage, JAM_URL } from '../core/shell.js';

const modal = document.getElementById('modal');

let closeCurrent = null;

/**
 * Panels need a visible cursor, so they hand it back and forth with the FPS
 * controller. Dispatched synchronously from inside the click that closes the
 * panel, so the re-lock still counts as a user gesture.
 */
function cursorNeeded(needed) {
  document.dispatchEvent(new CustomEvent('ui:cursor', { detail: needed }));
}

/** True while any modal panel owns the screen. */
export function modalOpen() {
  return !modal.hidden;
}

/**
 * Shows a panel. `build(close)` returns the element to display and may call
 * `close(value)` to resolve the returned promise.
 */
function open(build) {
  closeCurrent?.(undefined);
  return new Promise((resolve) => {
    const close = (value) => {
      if (closeCurrent !== close) return;
      closeCurrent = null;
      modal.hidden = true;
      modal.replaceChildren();
      hideCardPreview();
      cursorNeeded(false);
      resolve(value);
    };
    closeCurrent = close;
    modal.replaceChildren(build(close));
    modal.hidden = false;
    cursorNeeded(true);
  });
}

export function closeModal() {
  closeCurrent?.(undefined);
}

// --- Small builders ---------------------------------------------------------

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, v);
  }
  node.append(...children.filter(Boolean));
  return node;
}

function panel(...children) {
  return h('div', { class: 'panel' }, ...children);
}

function menu(items) {
  return h('div', { class: 'menu' }, ...items.map(({ label, onSelect, disabled }) =>
    h('button', { type: 'button', disabled: disabled ? '' : null, onClick: onSelect, text: label })));
}

// --- Title screen -----------------------------------------------------------

/**
 * @param {{canContinue?: boolean}} [opts] `canContinue` lights up U002. The
 *   item has been disabled since D1 because there was nothing to continue; the
 *   save is one day (see `core/save.js`), so it is lit exactly when one exists.
 */
export function titleScreen({ canContinue = false } = {}) {
  return open((close) => {
    // The jam credit is a SIBLING of the panel rather than a child of it.
    // `.panel` is capped at 88vh and has no scroll of its own, and the title
    // screen already stands about 565 px of the 634 available at 1280x720 —
    // the sun alone is 190 of them. Another hundred inside the frame overflows
    // it and there is nothing to catch the overflow. Outside, the credit is its
    // own row under the frame, which is where a credit belongs anyway. Making
    // the room it needs at 1280x720 — Tauri's default window — is a
    // `.title-stack`-scoped media query in the stylesheet, not anything here.
    const render = () => h('div', { class: 'title-stack' },
      panel(
        h('div', { class: 'title-mark', 'aria-hidden': 'true' }),
        h('h1', { text: 'SOL ADVENT' }),
        // N001 is this exact title, so the menu borrows it instead of a second copy.
        h('div', { class: 'sub', text: line('N001') }),
        menu([
          { label: ui('U001'), onSelect: () => close('new') },
          { label: ui('U002'), onSelect: () => close('continue'), disabled: !canContinue },
          { label: getLang() === 'ru' ? 'ЯЗЫК: РУССКИЙ' : 'LANGUAGE: ENGLISH', onSelect: () => { toggleLang(); modal.replaceChildren(render()); } },
        ]),
      ),
      // The mark is the jam's own artwork and carries its name inside the
      // picture, so it is `aria-hidden` with an empty `alt` and U046 above it
      // does the talking — which is also what names the link, through
      // `aria-labelledby`. Naming the jam in an `alt` would be a player-visible
      // string outside the localisation tables.
      //
      // A real `<a href>` and not a button: in a browser build that is already
      // the right behaviour and costs nothing, and middle-click and copy-link
      // keep working. Inside the exe there is no browser to hand it to, so
      // `openJamPage` takes the click and the shell opens it — see
      // `core/shell.js` for why a link followed in there would be the end of
      // the game session.
      h('div', { class: 'jam' },
        h('div', { class: 'jam-for', id: 'jam-for', text: ui('U046') }),
        h('a', {
          class: 'jam-link',
          href: JAM_URL,
          target: '_blank',
          rel: 'noopener noreferrer',
          'aria-labelledby': 'jam-for',
          onClick: (e) => { if (openJamPage()) e.preventDefault(); },
        },
        h('img', {
          class: 'jam-logo', src: '/assets/ui/jam-logo.webp', alt: '', 'aria-hidden': 'true',
        })),
      ),
    );
    return render();
  });
}

function toggleLang() {
  setLang(getLang() === 'ru' ? 'en' : 'ru');
  invalidateFaces();
}

// --- Pause / settings -------------------------------------------------------

export function pauseMenu({ onQuit, onModels } = {}) {
  return open((close) => {
    const render = () => panel(
      h('h2', { text: 'SOL ADVENT', style: 'text-align:center' }),
      menu([
        { label: getLang() === 'ru' ? 'ПРОДОЛЖИТЬ' : 'RESUME', onSelect: () => close('resume') },
        { label: (getLang() === 'ru' ? 'ЯЗЫК: РУССКИЙ' : 'LANGUAGE: ENGLISH'), onSelect: () => { toggleLang(); redraw(); } },
        {
          label: (getLang() === 'ru' ? 'РАЗРЕШЕНИЕ: ' : 'RESOLUTION: ') + settings.internalHeight + 'p',
          onSelect: () => { cycleResolution(); redraw(); },
        },
        {
          label: (getLang() === 'ru' ? 'ЧУВСТВИТЕЛЬНОСТЬ: ' : 'SENSITIVITY: ')
            + Math.round(settings.mouseSensitivity * 1000),
          onSelect: () => { cycleSensitivity(); redraw(); },
        },
        {
          label: (getLang() === 'ru' ? 'ФИЛЬТР CRT: ' : 'CRT FILTER: ') + (settings.crt ? 'ON' : 'OFF'),
          onSelect: () => { settings.crt = !settings.crt; saveSettings(); onSettingsChange?.(); redraw(); },
        },
        // Two rows, not one: the music and the effects are two buses and the
        // player may want the town's sea without the night's theme over it.
        {
          label: ui('U042') + ': ' + (settings.music ? 'ON' : 'OFF'),
          onSelect: () => {
            settings.music = !settings.music;
            saveSettings();
            setBusEnabled('music', settings.music);
            redraw();
          },
        },
        {
          label: ui('U043') + ': ' + (settings.sound ? 'ON' : 'OFF'),
          onSelect: () => {
            settings.sound = !settings.sound;
            saveSettings();
            setBusEnabled('sfx', settings.sound);
            redraw();
          },
        },
        // A developer view, listed beside the debug segment jumps rather than
        // hidden behind a build flag: the props are hand-written code and this
        // is the only place they can be judged one at a time.
        onModels ? { label: getLang() === 'ru' ? 'МОДЕЛИ' : 'MODELS', onSelect: () => close('models') } : null,
        onQuit ? { label: ui('U003'), onSelect: () => close('quit') } : null,
      ].filter(Boolean)),
    );
    const redraw = () => modal.replaceChildren(render());
    return render();
  });
}

// Raw mouse input feels different from the OS-accelerated kind, so the player
// needs to be able to retune without editing a file.
const SENSITIVITIES = [0.0011, 0.0016, 0.0022, 0.0030, 0.0040, 0.0055];
function cycleSensitivity() {
  const i = SENSITIVITIES.findIndex((v) => Math.abs(v - settings.mouseSensitivity) < 1e-6);
  settings.mouseSensitivity = SENSITIVITIES[(i + 1) % SENSITIVITIES.length];
  saveSettings();
}

const RESOLUTIONS = [240, 360, 480, 600, 720];
function cycleResolution() {
  const i = RESOLUTIONS.indexOf(settings.internalHeight);
  settings.internalHeight = RESOLUTIONS[(i + 1) % RESOLUTIONS.length];
  saveSettings();
  onSettingsChange?.();
}

let onSettingsChange = null;
export function setSettingsHandler(fn) {
  onSettingsChange = fn;
}

// --- Card grid --------------------------------------------------------------

function cardThumb(cardId, { onSelect, locked = false } = {}) {
  const button = h('button', { type: 'button', class: 'card-thumb', 'data-card': cardId });
  // A card the player has not been given yet is shown as its own back: the
  // collection has to prove twelve slots exist without spoiling what is in them,
  // so no name, no art and no preview.
  if (locked) {
    button.classList.add('locked', 'inert');
    button.append(cardBackThumb());
    return button;
  }
  button.append(cardCanvas(cardId));
  // A real element rather than a pseudo-element, so its position can be
  // measured — it has to stay clear of the frame's Power disc.
  button.append(h('span', { class: 'pick-badge', hidden: '' }));
  attachCardPreview(button, cardId);
  // A disabled button fires no pointer events, so read-only grids stay enabled
  // and simply do nothing on click; that keeps the preview working.
  if (onSelect) button.addEventListener('click', () => onSelect(cardId, button));
  else button.classList.add('inert');
  return button;
}

// --- Collection -------------------------------------------------------------

/**
 * The collection, always the full set. The player should be able to get and
 * see all twelve cards, so the ones still to come are shown face down in place
 * rather than left out — the grid is the progress bar.
 */
export function collectionScreen(collection) {
  return open((close) => {
    const grid = h('div', { class: 'card-grid' }, ...ALL_CARDS.map((id) =>
      cardThumb(id, { locked: !collection.includes(id) })));
    return panel(
      h('div', { class: 'row' },
        h('h2', { text: ui('U011') }),
        h('span', { class: 'hint', text: `${collection.length} / ${ALL_CARDS.length}` })),
      grid,
      menu([{ label: ui('U039'), onSelect: () => close() }]),
    );
  });
}

// --- Deck builder -----------------------------------------------------------

/**
 * Lets the player pick exactly `size` cards. Resolves with the chosen IDs.
 * @param {string[]} collection
 * @param {string[]} initial     previously chosen deck, pre-selected if legal
 */
export function deckBuilder(collection, initial = [], { size = config.deckSize } = {}) {
  return open((close) => {
    const picked = initial.filter((id) => collection.includes(id)).slice(0, size);

    const counter = h('span', { class: 'hint' });
    const confirm = h('button', { type: 'button' });
    const grid = h('div', { class: 'card-grid' });

    const refresh = () => {
      for (const button of grid.children) {
        const id = button.dataset.card;
        const index = picked.indexOf(id);
        button.classList.toggle('picked', index >= 0);
        const badge = button.querySelector('.pick-badge');
        badge.hidden = index < 0;
        badge.textContent = index >= 0 ? String(index + 1) : '';
      }
      counter.textContent = `${picked.length} / ${size}`;
      const ok = picked.length === size;
      confirm.disabled = !ok;
      confirm.textContent = ok ? ui('U040') : ui('U029');
    };

    const toggle = (id) => {
      const index = picked.indexOf(id);
      if (index >= 0) picked.splice(index, 1);
      else if (picked.length < size) picked.push(id);
      refresh();
    };

    grid.append(...collection.map((id) => cardThumb(id, { onSelect: toggle })));
    confirm.addEventListener('click', () => { if (picked.length === size) close([...picked]); });

    const body = panel(
      h('div', { class: 'row' },
        h('h2', { text: ui('U012') }),
        counter),
      h('div', { class: 'hint', text: ui('U013') + ' · ' + ui('U019') }),
      grid,
      h('div', { class: 'menu' }, confirm),
    );
    refresh();
    return body;
  });
}

/** A read-only look at one card, used for "inspect the keeper cards" beats. */
export function inspectCards(ids, headline) {
  return open((close) => panel(
    headline ? h('h2', { text: headline }) : null,
    h('div', { class: 'card-grid' }, ...ids.map((id) => cardThumb(id))),
    h('div', { class: 'hint' }, ...ids.map((id) => h('div', {
      text: `${pick(CARDS[id].name)} — ${ui('U014')} ${CARDS[id].power}, ${ui('U015')} ${ui({ dawn: 'U016', zenith: 'U017', dusk: 'U018' }[CARDS[id].affinity])}`,
    }))),
    menu([{ label: ui('U039'), onSelect: () => close() }]),
  ));
}
