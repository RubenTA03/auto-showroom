// Renders the hero car's turntable: the "fake 3D" of the home page is a sequence of still frames made here,
// once, from the realtime Three.js scene in client/render (the old viewer: night rooftop, car paint, HDR
// light). The app itself never loads three.js or opens a WebGL context.
//
//   node scripts/render-spin.mjs                 all paints, 72 frames each (every 5°)
//   node scripts/render-spin.mjs --colors=white --frames=8 --out=preview   quick look at the framing
//
// How: starts a Vite dev server for client/render (assets from assets-src/render-public), opens it in
// headless Microsoft Edge on the real GPU through the DevTools protocol, renders each frame at twice the
// final size (3840 x 2160) and scales it down with sharp (Lanczos) for clean edges, then saves WebP.
// Needs: client dependencies installed (vite, three), assets-src/tools installed (sharp), Microsoft Edge.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const { MODELS } = await import(pathToFileURL(path.join(ROOT, 'shared', 'catalog.js')).href);
const hero = MODELS.find((m) => m.hero);
const COLORS = args.colors ? args.colors.split(',') : hero.colors;
const FRAMES = Number(args.frames ?? 72);
const WIDTH = Number(args.width ?? 1920);
const HEIGHT = Math.round((WIDTH * 9) / 16);
const QUALITY = Number(args.quality ?? 44); // 44 keeps each 72-frame paint of the Ford under 4 MB
const OUT = path.join(ROOT, 'client', 'public', 'spin', hero.id);
const outDir = args.out ? path.resolve(args.out) : OUT;
const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 5199;
const CDP_PORT = 9341;

const sharp = createRequire(path.join(ROOT, 'assets-src', 'tools', 'package.json'))('sharp');
const { createServer } = await import(pathToFileURL(path.join(ROOT, 'client', 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await createServer({
  configFile: false,
  root: path.join(ROOT, 'client', 'render'),
  publicDir: path.join(ROOT, 'assets-src', 'render-public'),
  logLevel: 'warn',
  // no file watching: editing the app while a render runs must not reload the page halfway through
  server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false, watch: null, fs: { allow: [ROOT] } },
});
await server.listen();

const profile = fs.mkdtempSync(path.join(ROOT, 'assets-src', '.edge-profile-'));
const edge = spawn(EDGE, ['--headless=new', '--no-first-run', '--use-angle=d3d11', '--enable-gpu', '--use-gl=angle', '--ignore-gpu-blocklist',
  '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--hide-scrollbars',
  `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

async function cleanup() {
  try { edge.kill(); } catch { /* already gone */ }
  await server.close();
  await sleep(800);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}

try {
  let page;
  for (let i = 0; i < 120 && !page; i += 1) {
    try { page = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json()).find((t) => t.type === 'page'); } catch { /* starting */ }
    if (!page) await sleep(250);
  }
  if (!page) throw new Error('Edge did not start');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') console.error('page error:', msg.params.exceptionDetails.exception?.description);
  });
  const send = (method, params = {}) => new Promise((resolve) => { id += 1; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?quality=high` });
  for (let i = 0; i < 600 && !(await evaluate('window.spin?.ready === true')); i += 1) await sleep(200);
  if (!(await evaluate('window.spin?.ready === true'))) throw new Error('the scene did not get ready');
  const gpu = await evaluate('document.getElementById("stage").dataset.quality');
  console.log(`scene ready (quality tier: ${gpu}); ${COLORS.length} paint(s) x ${FRAMES} frames -> ${path.relative(ROOT, outDir)}`);

  const report = {};
  for (const color of COLORS) {
    const dir = path.join(outDir, color);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    await evaluate(`window.spin.setColor(${JSON.stringify(color)})`);
    await sleep(400);
    let bytes = 0;
    for (let k = 0; k < FRAMES; k += 1) {
      // turning the car clockwise seen from above = the camera going round it to the right
      await evaluate(`window.spin.angle(${(-360 * k) / FRAMES})`);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const file = path.join(dir, `${String(k).padStart(2, '0')}.webp`);
      await sharp(Buffer.from(shot.result.data, 'base64'))
        .resize(WIDTH, HEIGHT, { kernel: 'lanczos3' })
        .webp({ quality: QUALITY, effort: 6, smartSubsample: true })
        .toFile(file);
      bytes += fs.statSync(file).size;
    }
    report[color] = bytes;
    console.log(`${color.padEnd(7)} ${(bytes / 1024 / 1024).toFixed(2)} MB (${FRAMES} frames, ${(bytes / FRAMES / 1024).toFixed(0)} KB each)`);
  }
  if (!args.out) fs.writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify({ frames: FRAMES, width: WIDTH, height: HEIGHT, bytes: report }, null, 2)}\n`);
  ws.close();
} finally {
  await cleanup();
}
process.exit(0);
