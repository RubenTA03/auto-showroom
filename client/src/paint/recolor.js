// Simulated paint colour for a real photo: only the pixels of a per-photo paint mask change (made offline by
// scripts/build-paint-masks.mjs), everything else (glass, chrome, tyres, lights, background) stays untouched.
// Pure functions on RGBA arrays, shared by the browser (canvas) and the mask script's previews (node).
//
// Model: in linear light, each paint pixel = the paint's colour x how much light falls on it, plus a sheen on top.
// The "light" is the pixel's luminance divided by the paint's typical luminance (the median under the mask);
// the new paint keeps that shading and swaps the colour. What is brighter than the typical paint (reflections,
// highlights) is kept as light added on top, so highlights stay white and reflections stay where they were.

const toLin = new Float32Array(256);
for (let i = 0; i < 256; i += 1) {
  const c = i / 255;
  toLin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const toSrgb = (l) => {
  const v = l <= 0 ? 0 : l >= 1 ? 1 : l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  return Math.round(v * 255);
};
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** '#a3141a' -> [r, g, b] in linear light */
export function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [toLin[(n >> 16) & 255], toLin[(n >> 8) & 255], toLin[n & 255]];
}

const satOf = (r, g, b) => { const mx = Math.max(r, g, b); return mx > 0 ? (mx - Math.min(r, g, b)) / mx : 0; };
const median = (hist, n) => {
  let acc = 0;
  for (let b = 0; b < hist.length; b += 1) { acc += hist[b]; if (acc >= n / 2) return (b + 0.5) / hist.length; }
  return 0;
};

/** The paint's median linear luminance `y` and median saturation `sat` (pixels with mask alpha over 0.5).
 *  `mask` holds one byte per pixel. */
export function paintStats(rgba, mask) {
  const hy = new Uint32Array(1024);
  const hs = new Uint32Array(256);
  let n = 0;
  for (let i = 0, p = 0; i < mask.length; i += 1, p += 4) {
    if (mask[i] < 128) continue;
    const r = toLin[rgba[p]], g = toLin[rgba[p + 1]], b = toLin[rgba[p + 2]];
    hy[Math.min(1023, Math.floor(lum(r, g, b) * 1024))] += 1;
    hs[Math.min(255, Math.floor(satOf(r, g, b) * 256))] += 1;
    n += 1;
  }
  return n ? { y: Math.max(0.004, median(hy, n)), sat: median(hs, n) } : { y: 0.18, sat: 0 };
}

/**
 * Writes into `out` (RGBA, same size as `src`) the photo with the masked paint turned into `targetHex`.
 * `stats`: the paint's median luminance and saturation (paintStats). Options: `sheen` (0..1, how much of the light
 * above the typical paint stays white rather than tinted, for a grey or black original; on a coloured original
 * each pixel decides by itself: as saturated as the paint = more light on the paint, washed out = a reflection), `contrast` (exponent on the shading; under 1 flattens it, used
 * when going from a dark paint to a light one so the dark car's reflections do not turn into blotches).
 */
export function recolor(src, mask, out, targetHex, stats, { sheen = 0.6, contrast } = {}) {
  const ys = stats.y;
  const chromatic = stats.sat > 0.3;
  const [tr, tg, tb] = hexToLinear(targetHex);
  const ty = Math.max(0.002, lum(tr, tg, tb));
  // a light paint over a dark original amplifies every speck: flatten the shading the more the paint brightens
  const k = contrast ?? Math.min(1, Math.max(0.6, 1 - 0.12 * Math.log2(Math.max(1, ty / ys))));
  for (let i = 0, p = 0; i < mask.length; i += 1, p += 4) {
    const a = mask[i];
    out[p + 3] = src[p + 3];
    if (a === 0) { out[p] = src[p]; out[p + 1] = src[p + 1]; out[p + 2] = src[p + 2]; continue; }
    const r = toLin[src[p]], g = toLin[src[p + 1]], b = toLin[src[p + 2]];
    const y = lum(r, g, b);
    const s = y / ys;
    // shading: the paint's own light (up to the typical value), then the extra light (sheen and reflections)
    const shade = Math.min(s, 1) ** k;
    const extra = Math.max(0, y - ys);
    const sh = chromatic ? Math.min(1, Math.max(0, 1 - satOf(r, g, b) / stats.sat)) : sheen;
    const white = extra * sh; // white light on top
    const tint = (extra * (1 - sh)) / ys; // light that brightens the paint itself
    let nr = tr * (shade + tint) + white;
    let ng = tg * (shade + tint) + white;
    let nb = tb * (shade + tint) + white;
    // past 1 the colour bleeds to white, as a blown highlight does in a photo
    const over = Math.max(nr, ng, nb);
    if (over > 1) { const e = Math.min(1, (over - 1) / over); nr += (1 - nr) * e; ng += (1 - ng) * e; nb += (1 - nb) * e; }
    const w = a / 255;
    out[p] = Math.round(src[p] * (1 - w) + toSrgb(nr) * w);
    out[p + 1] = Math.round(src[p + 1] * (1 - w) + toSrgb(ng) * w);
    out[p + 2] = Math.round(src[p + 2] * (1 - w) + toSrgb(nb) * w);
  }
  return out;
}
