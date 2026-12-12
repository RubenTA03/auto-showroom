// Render harness: the realtime scene of the old viewer, driven by scripts/render-spin.mjs over the
// DevTools protocol. The car turns on its own axis in front of a fixed camera, so the background and the
// floor stay still in every frame and only the car moves. Nothing here ships with the app.
import { CarViewer } from './three/viewer.js';
import { COLORS, HERO } from '../../shared/catalog.js';
const colorById = (id) => COLORS.find((c) => c.id === id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stage = document.getElementById('stage');
const viewer = new CarViewer(stage, { reducedMotion: true });
viewer.controls.autoRotate = false;
viewer.controls.enabled = false;

window.spin = {
  ready: false,
  /** Fixed camera: azimuth and elevation in degrees, distance as a factor of the car's length. */
  camera({ azimuth = 38, elevation = 15, distance = 2.25, targetY = 0.6, fov = 30 } = {}) {
    const car = viewer.car;
    const a = (azimuth * Math.PI) / 180;
    const e = (elevation * Math.PI) / 180;
    const d = car.size.length * distance;
    viewer.camera.fov = fov;
    viewer.camera.updateProjectionMatrix();
    const ty = car.size.height * targetY;
    viewer.camera.position.set(Math.cos(e) * Math.cos(a) * d, ty + Math.sin(e) * d, Math.cos(e) * Math.sin(a) * d);
    viewer.controls.target.set(0, ty, 0);
    viewer.camera.lookAt(viewer.controls.target);
    viewer.requestRender();
  },
  setColor(id) { viewer.setConfig({ color: colorById(id) }); viewer.requestRender(); },
  /** Turns the car (and its contact shadow) to `deg` degrees and resolves once that frame is on screen. */
  async angle(deg) {
    viewer.car.holder.rotation.y = (deg * Math.PI) / 180;
    viewer.requestRender();
    await nextFrame();
    await nextFrame();
    return true;
  },
};

(async () => {
  await viewer.setModel(HERO, { color: colorById(HERO.defaults.colorId), wheels: 'original', extras: [] });
  // wait for the night HDRI and the sky photo (they load in the background)
  for (let i = 0; i < 200 && !(viewer.backdrop && stage.dataset.ready); i += 1) await sleep(100);
  await sleep(1500);
  window.spin.camera();
  await nextFrame();
  window.spin.ready = true;
})();
