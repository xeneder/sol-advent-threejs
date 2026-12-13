// Lays a prop's UV islands out into one small atlas.
//
// Two rules decide everything here, and both come from the texture size the
// project settled on: 64 texels per metre, painted 1:1 at 64-128 px.
//
//  1. **One density for the whole game.** An island's size in texels is its
//     size in metres times DENSITY, never "whatever fills the sheet". A
//     telephone and a bed sitting in the same room have to look equally coarse,
//     and normalising each prop to its own atlas is what makes one of them
//     look like a photograph next to the other.
//
//  2. **Integer texels.** At 64 px across, half a texel is 1.5% of the whole
//     canvas. Islands are snapped to whole texels and separated by a whole-texel
//     gutter, so a painter can find an island's edge by counting pixels, and so
//     mipmapping cannot bleed one island into its neighbour.

/** Texels per metre of surface. The single dial for the whole project. */
export const DENSITY = 64;

/**
 * Blank texels left BETWEEN islands. There is deliberately no border gutter:
 * prop textures clamp at the edge rather than repeat, so an island flush with
 * the sheet edge cannot bleed into anything. Reserving a border instead cost a
 * whole doubling of the sheet whenever an island came out exactly 128 texels —
 * a 2 m door leaf, a 2 m window head — which is often.
 */
const GUTTER = 1;

/** Atlas sizes we are willing to emit, smallest first. Powers of two only. */
const SIDES = [8, 16, 32, 64, 128, 256, 512];

/**
 * Every power-of-two sheet up to 512x512, ordered by area then by squareness,
 * so a prop takes the smallest sheet that fits and prefers a square one over a
 * long thin one of the same area.
 */
const SHEETS = (() => {
  const out = [];
  for (const w of SIDES) {
    for (const h of SIDES) {
      if (w / h > 4 || h / w > 4) continue;      // absurd aspect ratios help nobody
      out.push({ w, h });
    }
  }
  out.sort((a, b) => (a.w * a.h - b.w * b.h) || (Math.abs(a.w - a.h) - Math.abs(b.w - b.h)));
  return out;
})();

/**
 * MaxRects, best-short-side-fit, without rotation.
 *
 * Shelf packing was tried first and filled about 45% of the sheet, which on a
 * 128-pixel canvas means the painter is handed twice the area they need and
 * half of it is dead. This keeps a list of maximal free rectangles, drops each
 * island into the one that hugs it tightest, and splits what is left.
 *
 * Islands are deliberately never rotated. A rotated island breaks the promise
 * that up on the model is up on the canvas, and at this texture size a painter
 * navigating by eye needs that far more than the last few percent of fill.
 *
 * Returns null if the boxes do not fit the sheet.
 */
function maxRects(boxes, sheetW, sheetH, fit = 'short') {
  // Every island reserves its own trailing gutter, and the sheet is padded by
  // one gutter to match, so an island can end exactly on the sheet edge while
  // still never touching its neighbour.
  let free = [{ x: 0, y: 0, w: sheetW + GUTTER, h: sheetH + GUTTER }];
  const placed = [];

  for (const b of boxes) {
    // Reserve the gutter as part of the footprint, so neighbours never touch.
    const bw = b.w + GUTTER;
    const bh = b.h + GUTTER;

    // Two scores, because neither wins everywhere: short-side fit packs mixed
    // sizes tightly, area fit does better on a prop that is mostly a few big
    // faces -- which is most of them at this triangle budget.
    let best = null;
    let bestA = Infinity;
    let bestB = Infinity;
    for (const f of free) {
      if (f.w < bw || f.h < bh) continue;
      const dw = f.w - bw;
      const dh = f.h - bh;
      const a = fit === 'area' ? f.w * f.h - bw * bh : Math.min(dw, dh);
      const b = fit === 'area' ? Math.min(dw, dh) : Math.max(dw, dh);
      if (a < bestA || (a === bestA && b < bestB)) { best = f; bestA = a; bestB = b; }
    }
    if (!best) return null;

    const node = { ...b, x: best.x, y: best.y };
    placed.push(node);

    // Split every free rect the new node overlaps into the (up to four) maximal
    // rects around it, then drop any rect wholly inside another.
    const used = { x: node.x, y: node.y, w: bw, h: bh };
    const next = [];
    for (const f of free) {
      if (used.x >= f.x + f.w || used.x + used.w <= f.x
        || used.y >= f.y + f.h || used.y + used.h <= f.y) {
        next.push(f);
        continue;
      }
      if (used.y > f.y) next.push({ x: f.x, y: f.y, w: f.w, h: used.y - f.y });
      if (used.y + used.h < f.y + f.h) {
        next.push({ x: f.x, y: used.y + used.h, w: f.w, h: f.y + f.h - (used.y + used.h) });
      }
      if (used.x > f.x) next.push({ x: f.x, y: f.y, w: used.x - f.x, h: f.h });
      if (used.x + used.w < f.x + f.w) {
        next.push({ x: used.x + used.w, y: f.y, w: f.x + f.w - (used.x + used.w), h: f.h });
      }
    }
    free = next.filter((f) => f.w > 0 && f.h > 0).filter((a, i, all) => !all.some((b2, j) => i !== j
      && a.x >= b2.x && a.y >= b2.y
      && a.x + a.w <= b2.x + b2.w && a.y + a.h <= b2.y + b2.h
      && (a.w !== b2.w || a.h !== b2.h || i > j)));
  }
  return placed;
}

/**
 * Packs `mesh.islands` and writes normalised UVs into `mesh.uv`.
 *
 * @param {import('./mesh.js').Mesh} mesh
 * @param {object} [opts]
 * @param {number} [opts.density]  override texels per metre for this prop only
 * @param {number} [opts.max]      largest sheet side to consider
 * @returns {{width:number, height:number, islands:Array, density:number, used:number}}
 */
export function pack(mesh, { density = DENSITY, max = 256 } = {}) {
  // Island size in texels, from its size in metres. At least one texel each:
  // a door handle's end cap is a couple of centimetres and would otherwise
  // round away to nothing and collapse its UVs onto a point.
  const boxes = [...mesh.islands.values()].map((isl) => ({
    id: isl.id,
    src: isl,
    w: Math.max(1, Math.ceil((isl.maxU - isl.minU) * density)),
    h: Math.max(1, Math.ceil((isl.maxV - isl.minV) * density)),
  }));
  // MaxRects is order-sensitive, and no single ordering wins on every prop: a
  // wardrobe of big square faces wants area-first, a lamp of long thin ones
  // wants longest-side-first. Trying all four costs microseconds and routinely
  // saves a whole doubling of the sheet — which is a doubling of the canvas the
  // texture has to be painted on.
  const tie = (a, b) => a.id.localeCompare(b.id);
  const ORDERS = [
    (a, b) => (b.h - a.h) || (b.w - a.w) || tie(a, b),
    (a, b) => (b.w - a.w) || (b.h - a.h) || tie(a, b),
    (a, b) => (b.w * b.h - a.w * a.h) || tie(a, b),
    (a, b) => (Math.max(b.w, b.h) - Math.max(a.w, a.h)) || tie(a, b),
    (a, b) => ((b.w + b.h) - (a.w + a.h)) || tie(a, b),
  ];

  /**
   * Seeded shuffles on top of the sorted orders.
   *
   * MaxRects is greedy, so a set that provably fits can still be rejected by
   * every tidy ordering: the television needed 76% of a 128x128 sheet, had fit
   * one before, and after a small geometry change no sorted order could place
   * it — the packer doubled its canvas rather than the model getting bigger.
   * Twenty deterministic shuffles cost microseconds and settle it. The seed is
   * fixed, so a given prop always packs the same way and a texture painted
   * against one build still lines up on the next.
   */
  const shuffled = (seed) => {
    const out = [...boxes].sort((a, b) => (b.w * b.h - a.w * a.h) || tie(a, b));
    let s2 = seed >>> 0;
    for (let i = out.length - 1; i > 0; i--) {
      s2 = (s2 * 1664525 + 1013904223) >>> 0;
      const j = s2 % (i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const attempts = [];
  for (const order of ORDERS) attempts.push(() => [...boxes].sort(order));
  for (let i = 0; i < 20; i++) attempts.push(() => shuffled(0x5f3a1c + i * 2654435761));

  let sheet = null;
  let placed = null;
  for (const candidate of SHEETS) {
    if (candidate.w > max || candidate.h > max) continue;
    for (const make of attempts) {
      const sorted = make();
      for (const fit of ['short', 'area']) {
        const attempt = maxRects(sorted, candidate.w, candidate.h, fit);
        if (attempt) { sheet = candidate; placed = attempt; break; }
      }
      if (placed) break;
    }
    if (placed) break;
  }
  if (!placed) {
    const need = boxes.reduce((s2, b) => s2 + (b.w + GUTTER) * (b.h + GUTTER), 0);
    const widest = Math.max(...boxes.map((b) => b.w));
    const tallest = Math.max(...boxes.map((b) => b.h));
    throw new Error(
      `[uvpack] ${mesh.name}: ${boxes.length} islands need ~${need} texels `
      + `(largest ${widest}x${tallest}) and will not fit ${max}x${max} at ${density} texels/m. `
      + `Raise maxAtlas, lower density, or drop hidden faces.`,
    );
  }

  const byId = new Map(placed.map((p) => [p.id, p]));
  const uv = new Array(mesh.uvm.length);
  for (let i = 0; i < mesh.island.length; i++) {
    const p = byId.get(mesh.island[i]);
    const isl = p.src;
    const spanU = isl.maxU - isl.minU;
    const spanV = isl.maxV - isl.minV;
    // Metres inside the island -> 0..1 inside its box -> texels -> 0..1 of sheet.
    const fu = spanU > 1e-9 ? (mesh.uvm[i * 2] - isl.minU) / spanU : 0.5;
    const fv = spanV > 1e-9 ? (mesh.uvm[i * 2 + 1] - isl.minV) / spanV : 0.5;
    uv[i * 2] = (p.x + fu * p.w) / sheet.w;
    uv[i * 2 + 1] = 1 - (p.y + (1 - fv) * p.h) / sheet.h;
  }
  mesh.uv = uv;

  const used = placed.reduce((s, p) => s + p.w * p.h, 0) / (sheet.w * sheet.h);
  mesh.atlas = {
    width: sheet.w,
    height: sheet.h,
    density,
    used,
    islands: placed.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })),
  };
  return mesh.atlas;
}
