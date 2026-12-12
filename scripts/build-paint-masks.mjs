// Paint masks for the colour preview (a prototype on a few cars): for each photo listed in
// assets-src/paint/masks.json, a greyscale PNG the size of the app's photo where white = car paint, black = the
// rest (glass, chrome, tyres, lights, plates, background). Made by hand-drawn outlines (the car, minus glass,
// lights and plates, all in the photo's pixels) refined with a colour key on the paint (a hue range for a coloured
// car, "greyish and not too dark" for a silver or black one), a small morphological close (fills specks such as
// highlights), and a soft edge. A photo marked "outline": "sam" takes its outline instead from the AI masks in
// assets-src/paint/sam (SAM 2.1 small by Meta, Apache-2.0, run offline by scripts/sam-paint-outlines.py; the model
// is not shipped); the colour key and the rest are the same. Remove the mark to go back to the hand outline.
//   node scripts/build-paint-masks.mjs            -> client/public/paint/<car>/<photo>.png + shared/paintMasks.js
//   node scripts/build-paint-masks.mjs <dir>      -> also writes previews (overlay + every paint) into <dir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recolor, paintStats } from '../client/src/paint/recolor.js';
import { COLORS } from '../shared/catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(path.join(ROOT, 'assets-src', 'tools', 'package.json'))('sharp');
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets-src', 'paint', 'masks.json'), 'utf8'));
const previewDir = process.argv[2];

const poly = (pts) => `<polygon points="${pts.map(([x, y]) => `${x},${y}`).join(' ')}"/>`;

/** separable box max (dilate) or min (erode) of radius r on a 1-byte image */
function morph(src, w, h, r, max) {
  const pick = max ? Math.max : Math.min;
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let v = src[y * w + x];
      for (let d = Math.max(0, x - r); d <= Math.min(w - 1, x + r); d += 1) v = pick(v, src[y * w + d]);
      tmp[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let v = tmp[y * w + x];
      for (let d = Math.max(0, y - r); d <= Math.min(h - 1, y + r); d += 1) v = pick(v, tmp[d * w + x]);
      out[y * w + x] = v;
    }
  }
  return out;
}

function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let hue = 0;
  if (d) hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hue * 60 + 360) % 360, mx ? d / mx : 0, mx / 255];
}

function keyPass(key, r, g, b) {
  if (key.type === 'all') return true; // the outline alone decides (a car whose paint mirrors the grass, say)
  const [hh, s, v] = hsv(r, g, b);
  if (key.type === 'hue') {
    const [a, z] = key.hue; // degrees, may wrap (a > z)
    const inHue = a <= z ? hh >= a && hh <= z : hh >= a || hh <= z;
    return (inHue && s >= (v >= 0.6 && key.sMinBright !== undefined ? key.sMinBright : key.sMin) && v >= key.vMin) || (key.keepBright && v >= key.keepBright && s < 0.35);
  }
  // neutral paint: not saturated, within a brightness band
  return s <= key.sMax && v >= key.vMin && v <= (key.vMax ?? 1);
}

/** box mean of radius r over a Float32 image (integral image) */
function boxMean(src, w, h, r) {
  const ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) { row += src[y * w + x]; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row; }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0];
      out[y * w + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Guided filter (He, Sun and Tang 2010) with the photo's grey levels as guide: the hand-drawn edge of the mask
 *  snaps to the edges in the photo and gets a soft, photo-like transition. */
function guided(maskBytes, rgba, w, h, r, eps) {
  const n = w * h;
  const I = new Float32Array(n), P = new Float32Array(n), II = new Float32Array(n), IP = new Float32Array(n);
  for (let i = 0, q = 0; i < n; i += 1, q += 4) {
    I[i] = (0.299 * rgba[q] + 0.587 * rgba[q + 1] + 0.114 * rgba[q + 2]) / 255;
    P[i] = maskBytes[i] / 255; II[i] = I[i] * I[i]; IP[i] = I[i] * P[i];
  }
  const mI = boxMean(I, w, h, r), mP = boxMean(P, w, h, r), mII = boxMean(II, w, h, r), mIP = boxMean(IP, w, h, r);
  const A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = (mIP[i] - mI[i] * mP[i]) / (mII[i] - mI[i] * mI[i] + eps);
    A[i] = a; B[i] = mP[i] - a * mI[i];
  }
  const mA = boxMean(A, w, h, r), mB = boxMean(B, w, h, r);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) out[i] = Math.max(0, Math.min(255, Math.round((mA[i] * I[i] + mB[i]) * 255)));
  return out;
}

/** The AI outline of a photo marked "outline": "sam" (made offline by scripts/sam-paint-outlines.py with SAM 2.1):
 *  the car minus the parts, after filling holes in the car (reflections) and dropping part specks under 1500 px. */
async function samOutline(id, name, w, h) {
  const read = async (k) => Uint8Array.from(await sharp(path.join(ROOT, 'assets-src', 'paint', 'sam', `${id}__${name}__${k}.png`)).extractChannel(0).raw().toBuffer());
  const car = await read('car'), parts = await read('parts');
  const n = w * h;
  const near = (i) => { const x = i % w; return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < n - w ? i + w : -1]; };
  // holes: background not reachable from the border
  const outside = new Uint8Array(n);
  const stack = [];
  for (let x = 0; x < w; x += 1) stack.push(x, n - w + x);
  for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || car[i] > 127) continue;
    outside[i] = 1;
    for (const j of near(i)) if (j >= 0) stack.push(j);
  }
  // specks: small connected pieces of the parts mask
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s += 1) {
    if (seen[s] || parts[s] <= 127) continue;
    const comp = [s];
    seen[s] = 1;
    for (let k = 0; k < comp.length; k += 1) for (const j of near(comp[k])) if (j >= 0 && !seen[j] && parts[j] > 127) { seen[j] = 1; comp.push(j); }
    if (comp.length < 1500) for (const i of comp) parts[i] = 0;
  }
  const out = Buffer.alloc(n);
  for (let i = 0; i < n; i += 1) out[i] = (car[i] > 127 || !outside[i]) && parts[i] <= 127 ? 255 : 0;
  return out;
}

const entries = [];
for (const [id, photos] of Object.entries(spec)) {
  for (const [name, m] of Object.entries(photos)) {
    const file = path.join(ROOT, 'client', 'public', 'photos', id, `${name}.webp`);
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    // outline: the car (white) minus glass, lights, plates... (black)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#000"/>`
      + `<g fill="#fff">${m.include.map(poly).join('')}</g><g fill="#000">${(m.exclude ?? []).map(poly).join('')}</g></svg>`;
    const outline = m.outline === 'sam' ? await samOutline(id, name, w, h) : await sharp(Buffer.from(svg)).extractChannel(0).raw().toBuffer();
    const key = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < key.length; i += 1, p += 4) key[i] = outline[i] > 127 && keyPass(m.key, data[p], data[p + 1], data[p + 2]) ? 255 : 0;
    let mask = m.close ? morph(morph(key, w, h, m.close, true), w, h, m.close, false) : key;
    if (m.open) mask = morph(morph(mask, w, h, m.open, false), w, h, m.open, true);
    for (let i = 0; i < mask.length; i += 1) if (outline[i] <= 127) mask[i] = 0;
    let soft = await sharp(Buffer.from(mask), { raw: { width: w, height: h, channels: 1 } }).blur(m.feather ?? 1.2).extractChannel(0).raw().toBuffer();
    if (m.guided) {
      soft = guided(soft, data, w, h, m.guided.r, m.guided.eps);
      // nothing outside the (slightly grown) outline: the filter only moves the edge, never adds far-off pixels
      // and at most one pixel beyond the keyed mask: no halo over the background
      const cap = morph(mask, w, h, 1, true);
      for (let i = 0; i < soft.length; i += 1) soft[i] = cap[i] === 0 || soft[i] < 8 ? 0 : soft[i] > 247 ? 255 : soft[i];
    }
    const outDir = path.join(ROOT, 'client', 'public', 'paint', id);
    fs.mkdirSync(outDir, { recursive: true });
    const png = path.join(outDir, `${name}.png`);
    await sharp(soft, { raw: { width: w, height: h, channels: 1 } }).toColourspace('b-w').png({ compressionLevel: 9, palette: false }).toFile(png);
    const stats = paintStats(data, soft);
    entries.push([id, name, m.paint, m.sheen ?? 0.6, m.good ?? []]);
    console.log(`${id}/${name}: ${w}x${h}, ${Math.round(fs.statSync(png).size / 1024)} KB, paint luminance ${stats.y.toFixed(3)}, saturation ${stats.sat.toFixed(2)}`);

    if (previewDir) {
      fs.mkdirSync(previewDir, { recursive: true });
      const over = Buffer.from(data);
      for (let i = 0, p = 0; i < soft.length; i += 1, p += 4) {
        const a = soft[i] / 255 * 0.65;
        over[p] = over[p] * (1 - a) + 255 * a; over[p + 1] *= 1 - a; over[p + 2] = over[p + 2] * (1 - a) + 255 * a;
      }
      await sharp(over, { raw: { width: w, height: h, channels: 4 } }).jpeg({ quality: 88 }).toFile(path.join(previewDir, `${id}__mask.jpg`));
      for (const c of COLORS) {
        if (c.id === 'maroon') continue;
        const out = Buffer.alloc(data.length);
        recolor(data, soft, out, c.hex, stats, { sheen: m.sheen ?? 0.6 });
        await sharp(out, { raw: { width: w, height: h, channels: 4 } }).jpeg({ quality: 90 }).toFile(path.join(previewDir, `${id}__${c.id}.jpg`));
      }
    }
  }
}

const js = `// GENERATED by scripts/build-paint-masks.mjs from assets-src/paint/masks.json: do not edit by hand.
// Photos with a paint mask (client/public/paint/<car>/<photo>.png) for the simulated colour preview:
// [car id, photo name, paint of the car in the photo (a colour id), sheen for a grey or black original,
//  paints whose simulated preview passed a visual review at full size; the others are not offered].
const ROWS = ${JSON.stringify(entries)};

/** The paint mask of a photo ({ src, paint, sheen, good }) or undefined. */
export function paintMaskFor(id, name) {
  const row = ROWS.find(([car, photo]) => car === id && photo === name);
  return row && { src: \`paint/\${id}/\${name}.png\`, paint: row[2], sheen: row[3], good: row[4] };
}

/** Cars with at least one paint mask. */
export const PAINT_PREVIEW_CARS = [...new Set(ROWS.map(([car]) => car))];
`;
fs.writeFileSync(path.join(ROOT, 'shared', 'paintMasks.js'), js);
