// DOM shell and input for the model gallery.
//
// Kept out of game.js because it is a developer tool with its own controls, and
// out of modal.js because it must not cover the 3D view — the whole point is to
// look at what is behind it.

import { ModelGallery, MODES } from '../world/gallery.js';

let gallery = null;

function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids.filter(Boolean));
  return node;
}

const KEYS = [
  ['← →', 'prop'],
  ['↑ ↓', 'set'],
  ['S', 'scenes'],
  ['1-5', 'material / wire / checker / normals / backfaces'],
  ['G', 'grid'],
  ['Space', 'spin'],
  ['drag', 'orbit'],
  ['wheel', 'zoom'],
  ['Esc', 'close'],
];

/**
 * Opens the gallery over the canvas. Resolves when the player closes it.
 * @param {import('../game.js').Game} game
 */
export function openGallery(game) {
  gallery ??= new ModelGallery();
  gallery.setAspect(game.retro.aspect);
  gallery.show(gallery.index);

  const title = h('div', { class: 'gl-title' });
  const stats = h('div', { class: 'gl-stats' });
  const root = h('div', { class: 'gl-root' },
    h('div', { class: 'gl-bar' }, title, stats),
    h('div', { class: 'gl-keys' }, ...KEYS.map(([k, what]) =>
      h('span', {}, h('b', { text: k }), ' ', what))),
  );
  document.getElementById('ui').append(root);

  const redraw = () => {
    const i = gallery.info;
    title.textContent = `${i.position}  ${i.name}`;
    stats.textContent = i.kind === 'scene'
      ? `${i.tris} tris`
      : `${i.set} · ${i.tris} tris · ${i.atlas} · ${i.islands} islands · ${i.used} used · ${MODES[gallery.mode]}`;
  };
  gallery.onChange = redraw;
  redraw();

  // Any panel that happens to be up is hidden rather than closed: closing the
  // title screen would resolve its promise and start a new game underneath the
  // gallery. Visibility is restored on the way out and the promise never knows.
  const panel = document.getElementById('modal');
  const panelWasVisible = !panel.hidden;
  if (panelWasVisible) panel.style.visibility = 'hidden';

  const previous = game.mode;
  game.mode = 'gallery';
  game.gallery = gallery;
  game.player.enabled = false;
  game.player.releaseLock();
  document.dispatchEvent(new CustomEvent('ui:cursor', { detail: true }));

  return new Promise((resolve) => {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; };
    const onUp = () => { dragging = false; };
    const onMove = (e) => {
      if (!dragging) return;
      gallery.orbit(e.clientX - lastX, e.clientY - lastY);
      lastX = e.clientX; lastY = e.clientY;
    };
    const onWheel = (e) => { e.preventDefault(); gallery.zoom(e.deltaY); };

    const onKey = (e) => {
      const handled = () => { e.preventDefault(); e.stopPropagation(); };
      switch (e.code) {
        case 'Escape': handled(); close(); return;
        case 'ArrowRight': handled(); gallery.next(1); return;
        case 'ArrowLeft': handled(); gallery.next(-1); return;
        case 'ArrowUp': handled(); gallery.nextSet(-1); return;
        case 'ArrowDown': handled(); gallery.nextSet(1); return;
        case 'KeyS': handled(); gallery.showScene(gallery.sceneIndex + 1); return;
        case 'KeyG': handled(); gallery.toggleGrid(); return;
        case 'Space': handled(); gallery.spin = !gallery.spin; return;
        case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5':
          handled();
          gallery.mode = Number(e.code.slice(5)) - 1;
          gallery.cycleMode(0);
          return;
        default:
      }
    };

    const canvas = game.canvas;
    canvas.addEventListener('pointerdown', onDown);
    addEventListener('pointerup', onUp);
    addEventListener('pointermove', onMove);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    // Capture phase: game.js binds Escape and the Alt-digit jumps on window, and
    // a segment jump from inside the gallery would swap the world out under it.
    addEventListener('keydown', onKey, true);

    function close() {
      canvas.removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointermove', onMove);
      canvas.removeEventListener('wheel', onWheel);
      removeEventListener('keydown', onKey, true);
      root.remove();
      if (panelWasVisible) panel.style.visibility = '';
      gallery.onChange = null;
      game.gallery = null;
      game.mode = previous;
      document.dispatchEvent(new CustomEvent('ui:cursor', { detail: false }));
      resolve();
    }
  });
}
