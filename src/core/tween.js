// A very small tween runner. Everything animated in the card match goes through
// it so animations pause with the game loop instead of drifting on setTimeout.

export const EASE = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
};

function resolvePath(target, path) {
  const parts = path.split('.');
  let obj = target;
  for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
  return [obj, parts[parts.length - 1]];
}

export class Tweens {
  constructor() {
    this.items = [];
  }

  /** Runs `fn(easedT)` over `duration` seconds. Resolves when finished. */
  run(fn, duration, ease = EASE.out) {
    return new Promise((resolve) => {
      if (duration <= 0) { fn(1); resolve(); return; }
      this.items.push({ fn, duration, ease, t: 0, resolve });
    });
  }

  /** Tweens dotted numeric paths on an object, e.g. 'position.x'. */
  to(target, props, duration, ease = EASE.out) {
    const entries = Object.entries(props).map(([path, to]) => {
      const [obj, key] = resolvePath(target, path);
      return { obj, key, from: obj[key], to };
    });
    return this.run((t) => {
      for (const e of entries) e.obj[e.key] = e.from + (e.to - e.from) * t;
    }, duration, ease);
  }

  delay(seconds) {
    return this.run(() => {}, seconds, EASE.linear);
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.t += dt;
      const raw = Math.min(1, item.t / item.duration);
      item.fn(item.ease(raw));
      if (raw >= 1) {
        this.items.splice(i, 1);
        item.resolve();
      }
    }
  }

  clear() {
    for (const item of this.items) item.resolve();
    this.items.length = 0;
  }
}
