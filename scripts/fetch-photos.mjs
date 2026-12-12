// Downloads the catalogue photos listed in assets-src/photos/manifest.json from Wikimedia Commons. One-off step,
// run from the project root (it needs the network; the result is already in the project):
//   node scripts/fetch-photos.mjs
// For every photo it reads licence, author and file page from the Commons API (extmetadata), refuses anything
// that is not CC0, public domain, CC BY or CC BY-SA, and saves a scaled copy (Commons thumbnail, 1920 px wide
// or the original if it is smaller) as assets-src/photos/<car-id>/<name>.jpg. Only commons.wikimedia.org and
// upload.wikimedia.org are contacted, one API request every 1.5 s and one image every 4 s, backing off when asked.
// The downloads are data: nothing in them is executed; scripts/prepare-photos.mjs then makes the WebP files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(ROOT, 'assets-src', 'photos', 'manifest.json');
const HOSTS = /^https:\/\/(commons\.wikimedia\.org|upload\.wikimedia\.org)\//;
const LICENCES = /^(CC0( 1\.0)?|Public domain|CC BY(-SA)? \d(\.\d)?)$/i;
const MAX_BYTES = 75 * 1024 * 1024;

let last = 0;
let total = 0;
async function get(url, image = false) {
  url = url.replace(/^https:\/\/thumb\.wikimedia\.org\//, 'https://upload.wikimedia.org/');
  if (image) url = url.replace(/\?.*$/, '');
  if (!HOSTS.test(url)) throw new Error(`host not allowed: ${url}`);
  for (let attempt = 0; attempt < 9; attempt++) {
    const wait = last + (image ? 4000 : 1500) - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': 'portfolio-demo/1.0' }, redirect: 'error' });
    if (res.status === 429 || res.status >= 500) {
      const s = Math.max(Number(res.headers.get('retry-after')) || 0, 15 * (attempt + 1));
      console.error(`server busy (${res.status}), waiting ${s} s`);
      await new Promise((r) => setTimeout(r, s * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    if (!image) return res.json();
    if (!/^image\/(jpeg|png|webp)$/.test(res.headers.get('content-type') ?? '')) throw new Error(`not an image: ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    total += buf.length;
    if (total > MAX_BYTES) throw new Error('download budget (75 MB) exceeded, stopping');
    return buf;
  }
  throw new Error(`gave up: ${url}`);
}

const strip = (html = '') => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

for (const [id, photos] of Object.entries(manifest)) {
  const dir = path.join(ROOT, 'assets-src', 'photos', id);
  fs.mkdirSync(dir, { recursive: true });
  for (const p of photos) {
    const out = path.join(dir, `${p.name}.jpg`);
    const q = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', titles: `File:${p.title}`, prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1920', iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist',
    });
    const info = (await get(`https://commons.wikimedia.org/w/api.php?${q}`)).query.pages[0].imageinfo[0];
    const m = info.extmetadata;
    const licence = strip(m.LicenseShortName?.value);
    if (!LICENCES.test(licence)) throw new Error(`${p.title}: licence "${licence}" is not allowed`);
    // licence and page always come from the API; the author is kept as cleaned by hand if already set
    Object.assign(p, { license: licence, licenseUrl: (m.LicenseUrl?.value ?? '').replace(/^http:/, 'https:').replace(/(\/licenses\/[a-z-]+\/\d\.\d)$/, '$1/'), sourceUrl: info.descriptionurl });
    p.author ??= strip(m.Artist?.value);
    if (!fs.existsSync(out)) {
      const buf = await get(info.thumburl ?? info.url, true);
      if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error(`${p.title}: not a JPEG`);
      fs.writeFileSync(out, buf);
      console.log(`${id}/${p.name}: ${Math.round(buf.length / 1024)} KB (${licence}, ${p.author})`);
    }
  }
  fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
}
console.log(`downloaded ${(total / 1e6).toFixed(1)} MB`);
