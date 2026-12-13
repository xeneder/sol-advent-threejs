// Frame and input diagnostics, toggled with F3.
//
// A camera hitch that lasts a fraction of a second is impossible to judge by
// eye, and the two causes look identical while feeling different: a dropped
// frame (the world jumps because time passed without a redraw) or a mouse
// spike (one event carrying an implausible delta). This tells them apart:
// watch WORST/HITCH while turning, then watch MOUSE.

const WINDOW_MS = 2000;
const HITCH_MS = 1000 / 30;   // a frame this long is visible as a stutter

const root = document.createElement('div');
root.id = 'stats';
root.hidden = true;
document.body.appendChild(root);

const frames = [];            // { at, ms }
let worst = 0;
let hitches = 0;
let lastPaint = 0;

export const stats = {
  get visible() {
    return !root.hidden;
  },

  toggle() {
    root.hidden = !root.hidden;
    if (!root.hidden) { frames.length = 0; worst = 0; hitches = 0; }
  },

  /** Called once per frame from the game loop. */
  sample(dt, { renderer, player } = {}) {
    if (root.hidden) return;

    const now = performance.now();
    const ms = dt * 1000;
    frames.push({ at: now, ms });
    while (frames.length && now - frames[0].at > WINDOW_MS) frames.shift();

    worst = 0;
    hitches = 0;
    let total = 0;
    for (const f of frames) {
      total += f.ms;
      if (f.ms > worst) worst = f.ms;
      if (f.ms > HITCH_MS) hitches++;
    }

    if (now - lastPaint < 120) return;    // the readout itself must stay cheap
    lastPaint = now;

    const fps = frames.length > 1 ? (frames.length / (total / 1000)) : 0;
    const info = renderer?.info?.render;
    const mouse = player ? Math.round(player.maxMouseDelta) : 0;
    const spikes = player ? player.spikes : 0;
    if (player) player.maxMouseDelta = 0;

    root.textContent = [
      `FPS    ${fps.toFixed(0).padStart(4)}`,
      `FRAME  ${ms.toFixed(1).padStart(5)} ms`,
      `WORST  ${worst.toFixed(1).padStart(5)} ms   (last 2 s)`,
      `HITCH  ${String(hitches).padStart(4)}       (frames over ${HITCH_MS.toFixed(0)} ms)`,
      `MOUSE  ${String(mouse).padStart(4)} px      (biggest single event)`,
      `SPIKE  ${String(spikes).padStart(4)}       (clamped events, total)`,
      `INPUT  ${player?.rawInput ? ' raw' : ' os '}       (raw = no OS acceleration)`,
      info ? `DRAW   ${String(info.calls).padStart(4)}   TRIS ${info.triangles}` : '',
    ].filter(Boolean).join('\n');
  },
};
