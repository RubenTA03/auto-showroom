// CarViewer: owns the renderer, the camera and the controls, and shows one car at a time.
// React talks to it through a small API (setModel, setConfig, setMode, setExplode, selectPart...)
// and never touches Three.js objects directly.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildCar, loadCarAsset, loadEngineAsset } from './car.js';
import { createStage } from './stage.js';
import { createRooftop } from './rooftop.js';
import { loadNightBackdrop, loadNightEnvironment, SKY } from './backdrop.js';
import { QUALITY_TIERS, detectQuality, gpuName, isSoftwareRenderer, maxPixelRatio, nextLowerTier } from './quality.js';

// Two looks. Exterior: the car alone on a car-park rooftop at night, city lights behind (backdrop.js).
// Mechanics: the dark workshop with a studio HDRI ("studio_small_09" by Poly Haven, CC0), where the x-ray body,
// the engine stand and the labelled parts read better than over a busy photo. It is downloaded only the first
// time the mechanics view opens.
const LOOKS = {
  exterior: { exposure: 0.78, envIntensity: 1.0, background: '#07080b', fog: null },
  mechanics: { exposure: 1.05, envIntensity: 0.9, background: '#0b0d10', fog: [13, 32] },
};
const HDRI_URL = './assets3d/studio_small_09_1k.hdr';

/** three.js needs WebGL 2 (every current desktop and mobile browser has it, Safari since 15). */
export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const HIGHLIGHT = new THREE.Color('#3d9bff');

export class CarViewer {
  /**
   * @param {HTMLElement} container element that receives the canvas (keyboard focus goes here)
   * @param {object} opts { reducedMotion, onSelectPart(id|null), onContextLost(), onContextRestored(), onInteract() }
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.mode = 'exterior';
    this.explode = 0;
    this.explodeTarget = 0;
    this.selected = null;
    this.hotspotEls = new Map();
    this.animations = new Set();
    this.active = true;
    this.raf = null;
    this.idleFrames = 0;

    // no antialias on the canvas itself: the scene is drawn into a multisampled target (see the composer below)
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    // Quality tier (quality.js): high, medium or low, from ?quality= or from what the device looks like.
    // It only ever goes down at run time (see #adaptQuality), so it cannot oscillate.
    this.tier = detectQuality(renderer);
    this.software = isSoftwareRenderer(gpuName(renderer.getContext()));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio(this.tier, this.software)));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LOOKS.exterior.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'viewer-canvas';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LOOKS.exterior.background);
    // a procedural room first (instant), replaced by the night (or studio) HDRI as soon as it has downloaded
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.roomEnv = pmrem.fromScene(room, 0.04).texture;
    room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    pmrem.dispose();
    scene.environment = this.roomEnv;
    scene.environmentIntensity = 0.85;
    this.scene = scene;
    this.stage = createStage(scene, renderer);
    this.stage.setEnvironment(this.roomEnv, new THREE.Euler(0, Math.PI * 0.35, 0));
    this.rooftop = createRooftop(scene, renderer);    this.#loadNight();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 200);
    camera.position.set(6, 2, 5.5);
    this.camera = camera;

    // Post-processing: the scene is drawn in HDR (half float, 4x MSAA), a soft bloom picks up only what is
    // brighter than white (lamps, street lights, highlights on the clearcoat), then the output pass applies
    // the ACES tone mapping and the sRGB conversion.
    // The low tier skips all of this and draws straight to the screen (renderer.render applies the same tone
    // mapping): no HDR targets, no bloom, no MSAA.
    const tier = QUALITY_TIERS[this.tier];
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: tier.samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.45, 1.1);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.useComposer = tier.composer;
    this.#applyTier(true);
    this.#applyLook();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.035; // never below the floor
    controls.autoRotate = !this.reducedMotion;
    controls.autoRotateSpeed = 0.55;
    controls.target.set(0, 0.55, 0);
    this.controls = controls;

    this.ghost = new THREE.MeshPhysicalMaterial({
      color: '#9cc3ff', transparent: true, opacity: 0.085, roughness: 0.2, metalness: 0, depthWrite: false, envMapIntensity: 0.6,
    });
    this.raycaster = new THREE.Raycaster();

    this.#bindEvents();
    this.#resize();
  }

  /** Exterior look: HDR light first (reflections), then the sky photo. */
  #loadNight() {
    const tier = QUALITY_TIERS[this.tier];
    loadNightEnvironment(this.renderer, { low: !tier.hdEnvironment }).then((env) => {
      if (this.disposed) { env.dispose(); return; }
      this.nightEnv = env;
      this.#applyLook();
    }).catch(() => { /* keep the procedural room: the car still looks right, just with plainer reflections */ });
    loadNightBackdrop(this.renderer, { hd: tier.hdBackdrop }).then((sky) => {
      if (this.disposed) { sky.dispose(); return; }
      this.backdrop = sky;
      this.scene.add(sky.mesh);
      this.#applyLook();
    }).catch(() => { /* plain dark background instead of the photo */ });
  }

  /** Mechanics look: the studio HDRI, downloaded the first time the mechanics view opens. */
  #loadStudio() {
    if (this.studioLoading) return;
    this.studioLoading = true;
    new RGBELoader().loadAsync(HDRI_URL).then((hdr) => {
      if (this.disposed) { hdr.dispose(); return; }
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.studioEnv = pmrem.fromEquirectangular(hdr).texture;
      pmrem.dispose();
      hdr.dispose();
      this.stage.setEnvironment(this.studioEnv, new THREE.Euler(0, Math.PI * 0.35, 0));
      this.#applyLook();
    }).catch(() => { /* the procedural room stays */ });
  }

  /** Switches background, environment, exposure, set and lights between the night rooftop and the workshop. */
  #applyLook() {
    const studio = this.mode === 'mechanics';
    const look = studio ? LOOKS.mechanics : LOOKS.exterior;
    const scene = this.scene;
    if (studio) this.#loadStudio();
    const env = studio ? (this.studioEnv ?? this.roomEnv) : (this.nightEnv ?? this.roomEnv);
    scene.environment = env;
    scene.environmentIntensity = look.envIntensity;
    scene.environmentRotation.set(0, studio ? Math.PI * 0.35 : SKY.rotation, 0);
    scene.background = this.backdrop && !studio ? null : new THREE.Color(look.background);
    scene.fog = look.fog ? new THREE.Fog(look.background, ...look.fog) : null;
    if (this.backdrop) this.backdrop.mesh.visible = !studio;
    this.rooftop.setVisible(!studio);
    this.renderer.toneMappingExposure = look.exposure;
    // the workshop has no lamps to glow; its bright floor would only haze
    this.bloom.enabled = !studio && QUALITY_TIERS[this.tier].bloom;
    this.stage.setStudio(studio);
    this.requestRender();
  }

  // ------------------------------------------------------------------ events
  #bindEvents() {
    const el = this.renderer.domElement;
    const onChange = () => this.requestRender();
    const stopAuto = () => {
      this.touched = true;
      if (this.controls.autoRotate) {
        this.controls.autoRotate = false;
        this.opts.onInteract?.();
      }
    };
    this.controls.addEventListener('change', onChange);
    this.controls.addEventListener('start', stopAuto);
    let down = null;
    const onDown = (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; stopAuto(); };
    const onUp = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const quick = performance.now() - down.t < 500;
      down = null;
      if (moved < 6 && quick) this.#pick(e);
    };
    const onDbl = () => this.reset();
    const onKey = (e) => this.#onKey(e);
    const onWheel = () => stopAuto();
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('dblclick', onDbl);
    el.addEventListener('wheel', onWheel, { passive: true });
    this.container.addEventListener('keydown', onKey);
    const onVisibility = () => { this.active = !document.hidden && this.onScreen !== false; if (this.active) this.requestRender(); };
    document.addEventListener('visibilitychange', onVisibility);
    this.onScreen = true;
    this.io = new IntersectionObserver((entries) => {
      this.onScreen = entries[0]?.isIntersecting ?? true;
      onVisibility();
    });
    this.io.observe(this.container);
    this.ro = new ResizeObserver(() => this.#resize());
    this.ro.observe(this.container);
    // preventDefault lets the browser give the context back later (webglcontextrestored)
    const onLost = (e) => { e.preventDefault(); this.active = false; this.contextLost = true; this.opts.onContextLost?.(); };
    const onRestored = () => this.opts.onContextRestored?.();
    el.addEventListener('webglcontextlost', onLost);
    el.addEventListener('webglcontextrestored', onRestored);
    this.unbind = () => {
      this.controls.removeEventListener('change', onChange);
      this.controls.removeEventListener('start', stopAuto);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('dblclick', onDbl);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('webglcontextlost', onLost);
      el.removeEventListener('webglcontextrestored', onRestored);
      this.container.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      this.io.disconnect();
      this.ro.disconnect();
    };
  }

  #onKey(e) {
    if (e.target !== this.container) return; // buttons inside the viewer keep their own keys
    const step = e.shiftKey ? 0.3 : 0.12;
    let handled = true;
    if (e.key === 'ArrowLeft') this.#orbit(-step, 0, 1);
    else if (e.key === 'ArrowRight') this.#orbit(step, 0, 1);
    else if (e.key === 'ArrowUp') this.#orbit(0, -step * 0.6, 1);
    else if (e.key === 'ArrowDown') this.#orbit(0, step * 0.6, 1);
    else if (e.key === '+' || e.key === '=') this.#orbit(0, 0, 0.88);
    else if (e.key === '-' || e.key === '_') this.#orbit(0, 0, 1.14);
    else if (e.key === '0' || e.key === 'Home') this.reset();
    else handled = false;
    if (handled) {
      e.preventDefault();
      this.touched = true;
      if (this.controls.autoRotate) { this.controls.autoRotate = false; this.opts.onInteract?.(); }
    }
  }

  #orbit(dTheta, dPhi, zoom) {
    const c = this.controls;
    const offset = this.camera.position.clone().sub(c.target);
    const s = new THREE.Spherical().setFromVector3(offset);
    s.theta += dTheta;
    s.phi = THREE.MathUtils.clamp(s.phi + dPhi, c.minPolarAngle, c.maxPolarAngle);
    s.radius = THREE.MathUtils.clamp(s.radius * zoom, c.minDistance, c.maxDistance);
    this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(s));
    c.update();
    this.requestRender();
  }

  #resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.car) {
      this.controls.maxDistance = Math.max(12, this.#fitDistance() * 1.5);
      // until the visitor moves the camera, keep the car framed when the layout changes size
      if (!this.touched && !this.animations.size) {
        const view = this.#presetView('default');
        const angle = Math.atan2(this.camera.position.z, this.camera.position.x);
        const flat = Math.hypot(view.position[0], view.position[2]);
        this.camera.position.set(Math.cos(angle) * flat, view.position[1], Math.sin(angle) * flat);
        this.controls.target.set(...view.target);
        this.controls.update();
      }
    }
    this.requestRender();
  }

  // ------------------------------------------------------------------ render loop (on demand)
  requestRender() {
    this.dirty = true;
    this.idleFrames = 0;
    if (this.raf === null && this.active) {
      this.#quality.last = 0; // the loop was stopped: the next gap is a pause, not a frame time
      this.raf = requestAnimationFrame(this.#frame);
    }
  }

  #frame = (now) => {
    this.raf = null;
    if (!this.active) return;
    let busy = false;
    for (const anim of [...this.animations]) {
      busy = true;
      const t = Math.min(1, (now - anim.start) / anim.duration);
      anim.step(ease(t), t);
      if (t >= 1) { this.animations.delete(anim); anim.done?.(); }
    }
    const moved = this.controls.update();
    if (busy || moved || this.dirty) {
      this.#adaptQuality(now);
      if (this.useComposer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      this.#placeHotspots();
      this.dirty = false;
      this.idleFrames = 0;
      if (!this.container.dataset.ready) this.container.dataset.ready = 'true';
    } else {
      this.idleFrames += 1;
      this.#quality.last = 0; // a quiet frame breaks the measurement: only back-to-back drawn frames count
    }
    // keep looping while something moves; stop after a few quiet frames (saves battery when idle)
    if (this.idleFrames < 3 || this.controls.autoRotate) this.raf = requestAnimationFrame(this.#frame);
  };

  // Automatic quality: while something moves (the slow turn at the start, a drag, a camera flight), average
  // the time between frames. If a device cannot hold about 30 fps, step down one tier (high → medium → low,
  // then fewer pixels on low, down to 0.75x) and measure again. It never steps back up, so it cannot
  // oscillate between two tiers. Only back-to-back drawn frames are measured: a quiet frame or a restart of
  // the loop resets the clock, and a gap over 200 ms is not a measurement (a throttled or hidden tab, a hitch
  // while a texture uploads); a software renderer, whose frames are that slow, starts at 0.75x instead
  // (quality.js, maxPixelRatio). The first frames after a change are skipped (shaders compiling).
  #quality = { last: 0, sum: 0, count: 0, skip: 20 };
  #adaptQuality(now) {
    const q = this.#quality;
    const gap = now - q.last;
    q.last = now;
    if (gap <= 0 || gap > 200) return;
    if (q.skip > 0) { q.skip -= 1; return; }
    q.sum += gap;
    q.count += 1;
    if (q.count < 30) return;
    const avg = q.sum / q.count;
    q.sum = 0;
    q.count = 0;
    this.frameTime = avg;
    this.container.dataset.frameTime = avg.toFixed(1);
    if (avg <= 38) return; // ~26 fps and better is fine (and a 30 fps cap, like Safari's low-power mode, too)
    const lower = nextLowerTier(this.tier);
    if (lower) {
      this.tier = lower;
      this.#applyTier(false);
      this.#applyLook();
    } else {
      const ratio = this.renderer.getPixelRatio();
      if (ratio <= 0.75) return;
      this.renderer.setPixelRatio(Math.max(0.75, ratio - 0.25));
      this.#resize();
      this.container.dataset.pixelRatio = String(this.renderer.getPixelRatio());
    }
    q.skip = 15;
  }

  /** Applies the current tier to the renderer, the post-processing, the car and the rooftop. */
  #applyTier(initial) {
    const tier = QUALITY_TIERS[this.tier];
    const renderer = this.renderer;
    if (!initial) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio(this.tier, this.software)));
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
        if (rt.samples !== tier.samples) { rt.samples = tier.samples; rt.dispose(); } // rebuilt on next use
      }
      if (this.useComposer && !tier.composer) {
        // straight to the screen from now on: free the HDR targets and the bloom's mip chain
        this.composer.renderTarget1.dispose();
        this.composer.renderTarget2.dispose();
        this.bloom.dispose();
      }
      this.useComposer = tier.composer;
      if (!tier.hdBackdrop) this.backdrop?.setHd(false).then(() => this.requestRender());
      this.#resize();
    }
    this.car?.setQuality(this.tier);
    this.rooftop.setQuality(this.tier);
    this.container.dataset.quality = this.tier;
    this.container.dataset.pixelRatio = String(renderer.getPixelRatio());
  }

  #animate(duration, step, done) {
    if (this.reducedMotion || duration <= 0) { step(1, 1); done?.(); this.requestRender(); return; }
    const anim = { start: performance.now(), duration, step, done };
    this.animations.add(anim);
    this.requestRender();
  }

  // ------------------------------------------------------------------ camera
  /** What the camera frames: the car, or in the mechanics view the car plus the engine stand, with room
   *  for the parts to move apart. */
  #framing() {
    if (this.mode !== 'mechanics') return { ...this.car.size, centre: new THREE.Vector3(0, 0, 0) };
    const box = this.car.mechanicsBox();
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    return { length: size.x * 1.12, height: size.y * 1.25, width: size.z * 1.2, centre: centre.setY(0) };
  }

  #fitDistance() {
    const { length, height, width } = this.#framing();
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    // seen at three-quarters the car covers most of its length plus part of its width
    const byWidth = ((length * 0.92 + width * 0.55) * 1.18) / 2 / Math.tan(hfov / 2);
    const byHeight = (height * 2.2) / 2 / Math.tan(vfov / 2);
    return Math.max(byWidth, byHeight, 4.2);
  }

  #presetView(name) {
    const car = this.car;
    if (name === 'interior' && car.interiorView) return { position: car.interiorView.position, target: car.interiorView.target, inside: true };
    const d = this.#fitDistance();
    const { centre } = this.#framing();
    const target = [centre.x, car.size.height * 0.38, centre.z];
    const dirs = {
      default: [0.95, 0.3, 0.85],
      front: [1, 0.16, 0.12],
      side: [0.02, 0.12, 1],
      rear: [-1, 0.2, -0.28],
      top: [0.02, 1, 0.02],
    };
    const dir = new THREE.Vector3(...(dirs[name] ?? dirs.default)).normalize();
    const dist = name === 'side' ? d * 0.98 : name === 'top' ? d * 1.05 : name === 'default' ? d * 0.98 : d * 0.9;
    const pos = dir.multiplyScalar(dist).add(new THREE.Vector3(...target));
    return { position: pos.toArray(), target };
  }

  #flyTo({ position, target, inside = false }, duration = 900) {
    const c = this.controls;
    this.touched = true;
    c.minDistance = inside ? 0.3 : 2.2;
    const fromP = this.camera.position.clone();
    const fromT = c.target.clone();
    const toP = new THREE.Vector3(...position);
    const toT = new THREE.Vector3(...target);
    // when leaving the cabin the minimum distance must not snap the camera back inside
    this.#animate(duration, (k) => {
      this.camera.position.lerpVectors(fromP, toP, k);
      c.target.lerpVectors(fromT, toT, k);
    }, () => { if (!inside) c.minDistance = 2.6; });
  }

  setPreset(name) {
    if (!this.car) return;
    this.controls.autoRotate = false;
    this.#flyTo(this.#presetView(name));
  }

  reset() {
    if (!this.car) return;
    this.#flyTo(this.#presetView('default'));
  }

  focusHotspot(id) {
    const h = this.car?.hotspots.find((x) => x.id === id);
    if (!h) return;
    this.controls.autoRotate = false;
    this.#flyTo(h.view === 'interior' ? this.#presetView('interior') : h.view);
  }

  // ------------------------------------------------------------------ model and options
  /**
   * Shows a model. The 3D file is downloaded the first time (lazy: only when a viewer is on screen) and
   * cached. The first car appears directly; later ones slide in while the old one slides out (or swap
   * instantly with reduced motion). The old car's own GPU resources are disposed afterwards.
   * Resolves when the car is visible; rejects if the model could not be loaded.
   */
  async setModel(model, options) {
    const token = (this.loadToken = (this.loadToken ?? 0) + 1);
    this.pendingConfig = null;
    const asset = await loadCarAsset(model.id, this.tier);
    if (this.disposed || token !== this.loadToken) return; // a newer request (or unmount) won
    const next = buildCar(model, options, asset);
    next.setQuality(this.tier);
    const extras = this.stage.carExtras(next);
    const holder = new THREE.Group();
    holder.add(next.root, extras.group);
    next.holder = holder;
    next.beams = extras.beams;
    next.extras = extras;
    next.token = token;
    const prev = this.car;
    this.car = next;
    this.scene.add(holder);
    if (this.pendingConfig) { const cfg = this.pendingConfig; this.pendingConfig = null; this.setConfig(cfg); }
    this.#applyMode(true);
    next.setLights(Boolean(this.lightsOn));
    extras.beams.visible = Boolean(this.lightsOn) && this.mode === 'exterior';
    this.controls.maxDistance = Math.max(12, this.#fitDistance() * 1.5);
    if (!prev) {
      const view = this.#presetView('default');
      this.camera.position.set(...view.position);
      this.controls.target.set(...view.target);
      this.controls.minDistance = 2.6;
      this.requestRender();
      return;
    }
    const span = 9;
    holder.position.x = this.reducedMotion ? 0 : span;
    this.#animate(1100, (k) => {
      prev.holder.position.x = -span * k;
      holder.position.x = span * (1 - k);
    }, () => {
      this.scene.remove(prev.holder);
      prev.extras.dispose();
      prev.dispose();
    });
    if (this.mode === 'exterior') {
      const wasTouched = this.touched;
      this.#flyTo(this.#presetView('default'), 1100);
      this.touched = wasTouched;
    }
  }

  setConfig(config) {
    if (!this.car || this.loadToken !== this.car.token) {
      // the car is still loading: remember the latest options and apply them when it appears
      this.pendingConfig = { ...this.pendingConfig, ...config };
      if (!this.car) return;
    }
    const { color, wheels, interior, extras } = config;
    if (color) this.car.setColor(color);
    if (interior) this.car.setInterior(interior);
    if (wheels && wheels !== this.car.wheelStyle) {
      this.car.setWheels(wheels);
      this.car.wheelStyle = wheels;
      this.#applyExplode();
      if (this.selected === 'wheels') this.#highlight('wheels', true);
    }
    if (extras) this.car.setRoof(extras);
    this.requestRender();
  }

  setLights(on) {
    this.lightsOn = on;
    if (!this.car) return;
    this.car.setLights(on);
    this.car.beams.visible = on && this.mode === 'exterior';
    this.requestRender();
  }

  // ------------------------------------------------------------------ mechanics view
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (!this.car) return; // still loading: setModel applies the mode when the car appears
    this.#applyMode(false);
    this.controls.maxDistance = Math.max(12, this.#fitDistance() * 1.5);
    if (mode === 'exterior') {
      this.selectPart(null);
      this.setExplode(0);
    } else {
      this.controls.autoRotate = false;
    }
    this.#flyTo(this.#presetView('default'));
    this.requestRender();
  }

  #applyMode() {
    const car = this.car;
    if (!car) return;
    const xray = this.mode === 'mechanics';
    for (const mesh of car.xrayMeshes()) {
      if (xray) {
        if (!mesh.userData.realMaterial) mesh.userData.realMaterial = mesh.material;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(() => this.ghost) : this.ghost;
      } else if (mesh.userData.realMaterial) {
        mesh.material = mesh.userData.realMaterial;
        delete mesh.userData.realMaterial;
      }
    }
    if (xray) this.#ensureEngine(car);
    car.interiorGroup.visible = !xray;
    car.mechanicsGroup.visible = xray;
    if (car.beams) car.beams.visible = !xray && Boolean(this.lightsOn);
    this.#applyExplode();
    this.#applyLook();
  }

  /** Oldsmobile: downloads the reference V8 the first time the mechanics view opens (once, then cached). */
  async #ensureEngine(car) {
    if (!car.needsEngine || car.engineRig || car.engineLoading) return;
    car.engineLoading = true;
    let asset;
    try {
      asset = await loadEngineAsset();
    } catch (err) {
      car.engineLoading = false; // the car's own wheels and lamps still work
      console.warn("The engine model could not be loaded", err);
      return;
    }
    car.engineLoading = false;
    if (this.disposed || this.car !== car) return;
    car.attachEngine(asset);
    this.controls.maxDistance = Math.max(12, this.#fitDistance() * 1.5);
    this.#applyExplode();
    if (this.requestedPart && !this.selected) this.selectPart(this.requestedPart); // chosen while it was loading
    this.requestRender();
  }

  /** 0 = assembled, 1 = fully exploded. Animated unless reduced motion is on. */
  setExplode(value) {
    const from = this.explode;
    const to = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    this.explodeTarget = to;
    this.animations.forEach((a) => { if (a.kind === 'explode') this.animations.delete(a); });
    if (this.reducedMotion || Math.abs(to - from) < 0.002) {
      this.explode = to;
      this.#applyExplode();
      this.requestRender();
      return;
    }
    const anim = {
      kind: 'explode', start: performance.now(), duration: 450,
      step: (k) => { this.explode = from + (to - from) * k; this.#applyExplode(); },
    };
    this.animations.add(anim);
    this.requestRender();
  }

  #applyExplode() {
    if (!this.car) return;
    const t = this.mode === 'mechanics' ? this.explode : 0;
    for (const part of this.car.parts.values()) {
      for (const r of part.roots) r.obj.position.copy(r.base).addScaledVector(r.offset, t);
    }
    this.car.extras?.setShadowFade(t);
  }

  partIds() {
    return this.car ? [...this.car.parts.keys()] : [];
  }

  #highlight(id, on) {
    const part = this.car?.parts.get(id);
    if (!part) return;
    for (const mesh of part.meshes) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        if (!m.emissive) continue;
        if (on) {
          if (m.userData.baseEmissive === undefined) m.userData.baseEmissive = { color: m.emissive.clone(), intensity: m.emissiveIntensity };
          m.emissive.copy(HIGHLIGHT);
          m.emissiveIntensity = 0.55;
        } else if (m.userData.baseEmissive) {
          m.emissive.copy(m.userData.baseEmissive.color);
          m.emissiveIntensity = m.userData.baseEmissive.intensity;
          delete m.userData.baseEmissive;
        }
      }
    }
  }

  /** Highlights a part and moves the camera closer to it. null clears the selection. */
  selectPart(id) {
    if (this.selected) this.#highlight(this.selected, false);
    this.requestedPart = id;
    this.selected = id && this.car?.parts.has(id) ? id : null;
    if (!this.selected) { this.requestRender(); return; }
    this.#highlight(this.selected, true);
    this.#applyExplode();
    const part = this.car.parts.get(this.selected);
    const box = new THREE.Box3();
    for (const r of part.roots) box.expandByObject(r.obj);
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    // engine parts: look from the front-side of the stand, so the car stays behind them instead of in the way
    const dir = part.onStand ? new THREE.Vector3(0.85, 0.6, 0.5) : this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.y < 0.4) dir.y = 0.4;
    dir.normalize();
    const dist = THREE.MathUtils.clamp(size * 1.8, part.onStand ? 3.8 : 3.2, this.#fitDistance());
    this.#flyTo({ position: centre.clone().addScaledVector(dir, dist).toArray(), target: centre.toArray() }, 800);
  }

  #pick(event) {
    if (this.mode !== 'mechanics' || !this.car) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = [];
    for (const part of this.car.parts.values()) targets.push(...part.meshes);
    const hit = this.raycaster.intersectObjects(targets, false)[0];
    const id = hit?.object.userData.partId ?? null;
    this.selectPart(id);
    this.opts.onSelectPart?.(id);
  }

  // ------------------------------------------------------------------ hotspots (DOM buttons over the canvas)
  setHotspotElements(map) {
    this.hotspotEls = map;
    this.requestRender();
  }

  hotspotIds() {
    return this.car ? this.car.hotspots.map((h) => h.id) : [];
  }

  #placeHotspots() {
    if (!this.car || !this.hotspotEls.size) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const camPos = this.camera.position;
    this.car.holder.updateMatrixWorld();
    for (const hs of this.car.hotspots) {
      const el = this.hotspotEls.get(hs.id);
      if (!el) continue;
      const p = hs.position.clone().applyMatrix4(this.car.holder.matrixWorld);
      const facing = hs.normal.dot(camPos.clone().sub(p).normalize()) > 0.05;
      const ndc = p.clone().project(this.camera);
      const visible = this.mode === 'exterior' && facing && ndc.z < 1 && Math.abs(ndc.x) < 0.95 && Math.abs(ndc.y) < 0.92
        && camPos.distanceTo(this.controls.target) > 1.2;
      el.style.transform = `translate(${((ndc.x + 1) / 2) * w}px, ${((1 - ndc.y) / 2) * h}px)`;
      el.dataset.visible = visible ? 'true' : 'false';
      el.tabIndex = visible ? 0 : -1;
    }
  }

  // ------------------------------------------------------------------ cleanup
  dispose() {
    this.disposed = true;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.active = false;
    this.unbind?.();
    this.controls.dispose();
    if (this.contextLost) {
      // Everything on the GPU went with the lost context; deleting it now (even after the browser restored the
      // context) would only log "object does not belong to this context". The JS side is garbage collected.
      this.animations.clear();
      this.renderer.domElement.remove();
      return;
    }
    for (const anim of this.animations) anim.done?.(); // finishes a car swap, so the old car is disposed too
    this.animations.clear();
    if (this.car) {
      this.scene.remove(this.car.holder);
      this.car.extras.dispose();
      this.car.dispose();
    }
    this.stage.dispose();
    this.rooftop.dispose();
    this.ghost.dispose();
    this.backdrop?.dispose();
    for (const env of [this.roomEnv, this.nightEnv, this.studioEnv]) env?.dispose();
    for (const pass of this.composer.passes) pass.dispose?.();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
