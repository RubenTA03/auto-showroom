// Turns the downloaded originals in assets-src/ into the files the offline render harness uses
// (assets-src/render-public/assets3d/, served only while scripts/render-spin.mjs renders the turntable).
// It is a one-off preparation step, not part of the app: run it only if you change the source assets.
//
//   1. cd assets-src/tools && npm install        (installs glTF-Transform, sharp and meshoptimizer there)
//   2. node scripts/prepare-assets.mjs           (from the project root)
//
// The car itself is prepared by scripts/prepare-cars.mjs. This one copies the studio HDRI and builds the night
// rooftop lighting and backdrop of the renders.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(ROOT, 'assets-src', 'tools');
const req = createRequire(path.join(TOOLS, 'package.json'));
const load = async (name) => import(pathToFileURL(req.resolve(name)).href);

const sharp = (await load('sharp')).default;

const SRC_HDR = path.join(ROOT, 'assets-src', 'hdri', 'studio_small_09_1k.hdr');
const OUT_DIR = path.join(ROOT, 'assets-src', 'render-public', 'assets3d');
fs.mkdirSync(OUT_DIR, { recursive: true });


fs.copyFileSync(SRC_HDR, path.join(OUT_DIR, 'studio_small_09_1k.hdr'));

// --- Night rooftop scene for the exterior view -------------------------------------------------
// "Rooftop Night" by Poly Haven (CC0). Two light files come out of the 2k/4k originals:
//   - rooftop_night_1k.hdr: a 1024x512 Radiance file (2x2 average of the 2k one) for lighting and reflections
//   - rooftop_night_bg.jpg: the 4k panorama as an 8-bit JPEG for the visible backdrop. To keep the city
//     lights brighter than white (so they still glow through the tone mapping and the bloom), each linear
//     value x is stored as y = kx / (1 + kx) (Reinhard, invertible) and the viewer turns it back into
//     x = y / (k (1 - y)). BG_KEY = k must match the constant in client/render/three/backdrop.js.
const BG_KEY = 2;
const SRC_NIGHT_2K = path.join(ROOT, 'assets-src', 'hdri', 'rooftop_night_2k.hdr');
const SRC_NIGHT_4K = path.join(ROOT, 'assets-src', 'hdri', 'rooftop_night_4k.hdr');

/** Reads a Radiance .hdr (flat or new-style run-length encoded scanlines) into linear float RGB. */
function readHdr(file) {
  const buf = fs.readFileSync(file);
  let pos = 0;
  const line = () => { let s = ''; while (buf[pos] !== 0x0a) s += String.fromCharCode(buf[pos++]); pos += 1; return s; };
  while (line() !== '') { /* header */ }
  const [, H, W] = /-Y (\d+) \+X (\d+)/.exec(line()).map(Number);
  const data = new Float32Array(W * H * 3);
  const scan = new Uint8Array(W * 4);
  for (let y = 0; y < H; y += 1) {
    if (buf[pos] === 2 && buf[pos + 1] === 2 && ((buf[pos + 2] << 8) | buf[pos + 3]) === W) {
      pos += 4;
      for (let c = 0; c < 4; c += 1) {
        for (let x = 0; x < W;) {
          let n = buf[pos++];
          if (n > 128) { n -= 128; const v = buf[pos++]; while (n--) scan[(x++) * 4 + c] = v; } else while (n--) scan[(x++) * 4 + c] = buf[pos++];
        }
      }
    } else {
      scan.set(buf.subarray(pos, pos + W * 4));
      pos += W * 4;
    }
    for (let x = 0; x < W; x += 1) {
      const e = scan[x * 4 + 3];
      const f = e ? 2 ** (e - 136) : 0;
      const o = (y * W + x) * 3;
      data[o] = scan[x * 4] * f;
      data[o + 1] = scan[x * 4 + 1] * f;
      data[o + 2] = scan[x * 4 + 2] * f;
    }
  }
  return { W, H, data };
}

/** Writes linear float RGB as a run-length encoded Radiance .hdr (what three.js's RGBELoader reads). */
function writeHdr(file, { W, H, data }) {
  const chunks = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`, 'latin1')];
  const scan = new Uint8Array(W * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const o = (y * W + x) * 3;
      const v = Math.max(data[o], data[o + 1], data[o + 2]);
      if (v < 1e-32) { scan.fill(0, x * 4, x * 4 + 4); continue; }
      const e = Math.ceil(Math.log2(v) + 1e-9);
      const s = 256 / 2 ** e;
      scan[x * 4] = Math.min(255, Math.floor(data[o] * s));
      scan[x * 4 + 1] = Math.min(255, Math.floor(data[o + 1] * s));
      scan[x * 4 + 2] = Math.min(255, Math.floor(data[o + 2] * s));
      scan[x * 4 + 3] = e + 128;
    }
    const out = [2, 2, W >> 8, W & 255];
    for (let c = 0; c < 4; c += 1) {
      const ch = (i) => scan[i * 4 + c];
      let x = 0;
      while (x < W) {
        let run = 1;
        while (x + run < W && run < 127 && ch(x + run) === ch(x)) run += 1;
        if (run >= 4) { out.push(128 + run, ch(x)); x += run; continue; }
        let lit = 0; // literal bytes up to the next run of 4 or more
        while (x + lit < W && lit < 128) {
          const v = ch(x + lit);
          if (x + lit + 3 < W && ch(x + lit + 1) === v && ch(x + lit + 2) === v && ch(x + lit + 3) === v) break;
          lit += 1;
        }
        out.push(lit);
        for (let i = 0; i < lit; i += 1) out.push(ch(x + i));
        x += lit;
      }
    }
    chunks.push(Buffer.from(out));
  }
  fs.writeFileSync(file, Buffer.concat(chunks));
}

const night2k = readHdr(SRC_NIGHT_2K);
{
  const W = night2k.W / 2;
  const H = night2k.H / 2;
  const data = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        const at = (yy, xx) => night2k.data[(yy * night2k.W + xx) * 3 + c];
        data[(y * W + x) * 3 + c] = (at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) / 4;
      }
    }
  }
  writeHdr(path.join(OUT_DIR, 'rooftop_night_1k.hdr'), { W, H, data });
  // and a 512x256 one (2x2 average again) for the low quality tier: a quarter of the download and of the work
  const W2 = W / 2;
  const H2 = H / 2;
  const small = new Float32Array(W2 * H2 * 3);
  for (let y = 0; y < H2; y += 1) {
    for (let x = 0; x < W2; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        const at = (yy, xx) => data[(yy * W + xx) * 3 + c];
        small[(y * W2 + x) * 3 + c] = (at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) / 4;
      }
    }
  }
  writeHdr(path.join(OUT_DIR, 'rooftop_night_512.hdr'), { W: W2, H: H2, data: small });
}
// The backdrop is only the sky and the skyline far away: the floor of the photo is never shown (the rooftop
// around the car is real 3D geometry, see client/src/three/rooftop.js). So only the top of the panorama is
// kept, from the zenith down to 8.4 degrees below the horizon (BG_ROWS of every 2048 rows; BG_V_MIN in
// backdrop.js must match): 45 % less to download and to keep in video memory.
const BG_ROWS = 1120;
// The photo was taken on a rooftop: a curved hall and two stair houses stand a few metres from the camera. Drawn
// at infinity behind our own parapet they would read as giant flat buildings next door, so they are painted out:
// above the skyline the sky is rebuilt from the clean sky right above each structure (keeping the vertical glow
// of a clean stretch of sky), and the skyline band below is cloned, mirrored, from a clean stretch of city lights
// between two of the photo's lamps. Regions in u (0..1 across the panorama) and degrees of elevation.
const PAINT_OUT = [
  { u0: -0.014, u1: 0.416, top: 13.5 }, // curved hall, the low building and lamp beside it, small stair house
  { u0: 0.648, u1: 0.746, top: 16.5 }, // big stair house
];
const CLEAN_SKYLINE = [0.45, 0.57];
const SKYLINE_TOP = 4; // degrees: below this the band of city lights is cloned
function paintOutStructures(data, W, H) {
  const out = Float32Array.from(data.subarray(0, W * H * 3));
  const scale = W / 4096; // feathering in pixels of the 4k image
  const feather = Math.round(72 * scale);
  const blur = Math.round(64 * scale); // the clean sky above is averaged sideways, or its clouds turn into streaks
  const rowOf = (deg) => Math.round(((90 - deg) * (W / 2)) / 180);
  const at = (x, r, c) => data[(r * W + (((x % W) + W) % W)) * 3 + c];
  const sx0 = Math.round(CLEAN_SKYLINE[0] * W);
  const span = Math.round(CLEAN_SKYLINE[1] * W) - sx0;
  // vertical profile of the clean sky (average of the clean stretch, per row and channel)
  const ref = new Float32Array(H * 3);
  for (let r = 0; r < H; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      let s = 0;
      for (let x = sx0; x < sx0 + span; x += 1) s += at(x, r, c);
      ref[r * 3 + c] = s / span;
    }
  }
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rSky = rowOf(SKYLINE_TOP);
  for (const p of PAINT_OUT) {
    const x0 = Math.round(p.u0 * W);
    const x1 = Math.round(p.u1 * W);
    const rTop = rowOf(p.top);
    const a0 = rTop - feather - Math.round(24 * scale); // band of clean sky above the structure
    const a1 = rTop - feather;
    for (let x = x0 - feather; x <= x1 + feather; x += 1) {
      const anchor = [0, 0, 0];
      const n = (a1 - a0) * (2 * blur + 1);
      for (let r = a0; r < a1; r += 1) {
        for (let dx = -blur; dx <= blur; dx += 1) for (let c = 0; c < 3; c += 1) anchor[c] += at(x + dx, r, c) / n;
      }
      const k = (((x - x0) % (2 * span)) + 2 * span) % (2 * span);
      const srcX = sx0 + (k < span ? k : 2 * span - 1 - k);
      const wx = Math.min(1, (x - (x0 - feather)) / feather, ((x1 + feather) - x) / feather);
      for (let r = rTop - feather; r < H; r += 1) {
        const w = wx * smooth(rTop - feather, rTop, r);
        const vb = smooth(rSky - 14 * scale, rSky + 14 * scale, r);
        const i = (r * W + (((x % W) + W) % W)) * 3;
        for (let c = 0; c < 3; c += 1) {
          const refA = Math.max(1e-6, ref[Math.round((a0 + a1) / 2) * 3 + c]);
          const sky = anchor[c] * (ref[r * 3 + c] / refA);
          const fill = sky * (1 - vb) + at(srcX, r, c) * vb;
          out[i + c] = data[i + c] * (1 - w) + fill * w;
        }
      }
    }
  }
  return out;
}
const night4k = readHdr(SRC_NIGHT_4K);
{
  const W = night4k.W;
  const H = (BG_ROWS * night4k.H) / 2048;
  const data = paintOutStructures(night4k.data, W, H);
  const px = Buffer.alloc(W * H * 3);
  const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let i = 0; i < W * H * 3; i += 1) {
    const kx = BG_KEY * data[i];
    px[i] = Math.round(Math.min(254, 255 * srgb(kx / (1 + kx))));
  }
  const jpeg = { quality: 84, mozjpeg: true, chromaSubsampling: '4:2:0' };
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).jpeg(jpeg).toFile(path.join(OUT_DIR, 'rooftop_night_bg.jpg'));
  // half size for the medium and low quality tiers (and for small screens)
  await sharp(px, { raw: { width: W, height: H, channels: 3 } })
    .resize(W / 2, H / 2, { kernel: 'lanczos3' })
    .jpeg(jpeg)
    .toFile(path.join(OUT_DIR, 'rooftop_night_bg_2k.jpg'));
}

const kb = (f) => `${(fs.statSync(f).size / 1024).toFixed(0)} KB`;
console.log(`hdri ${kb(SRC_HDR)} (copied as is)`);
console.log(`night light  ${kb(SRC_NIGHT_2K)} -> ${kb(path.join(OUT_DIR, 'rooftop_night_1k.hdr'))}`);
console.log(`night light (low tier) -> ${kb(path.join(OUT_DIR, 'rooftop_night_512.hdr'))}`);
console.log(`night backdrop  ${kb(SRC_NIGHT_4K)} -> ${kb(path.join(OUT_DIR, 'rooftop_night_bg.jpg'))} (+ ${kb(path.join(OUT_DIR, 'rooftop_night_bg_2k.jpg'))} half size)`);
