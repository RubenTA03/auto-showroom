// OFFLINE ONLY: this realtime scene (client/render) is no longer shipped; scripts/render-spin.mjs uses it to
// draw the turntable frames of the hero car, today the Ford Model T prepared by scripts/prepare-ford.mjs.
// It was written for several cars, so it still has code for mechanics views that the renders never open.
//
// One showroom car built from a third-party glTF model (see CREDITS.md). The preparation script orients
// it with the front towards +x, wheels on the
// ground (y = 0), badges and tyre lettering removed, textures resized, one "Body" node plus Wheel_XX (and,
// where the model has them, Brake_XX) nodes, lamps named lamp_front / lamp_rear, compressed with meshopt.
// The models are not ours; what this file adds is the interaction around them: recolourable clearcoat
// paint, physical glass, matte rubber, lights, a fictional number plate, hotspots, and turning the real
// wheel, brake and lamp nodes into parts that the mechanics view can x-ray, highlight and explode.
// None of these models has an engine inside. Only the Oldsmobile shows one: a separate third-party V8
// (v8-engine.glb, CC BY 4.0), labelled in the UI as a reference V8 on a stand, never as the car's own.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildMechanics } from './mechanics.js';

const ENGINE_URL = './assets3d/v8-engine.glb';
const assetCache = new Map();
let enginePromise = null;

/** URL of a car model: the low quality tier gets a lighter file (same geometry, textures at half size). */
export function carAssetUrl(id, tier) {
  return `./assets3d/${id}${tier === 'low' ? '-low' : ''}.glb`;
}

/**
 * Loads (once per file) and caches a car model. Only the chosen car is downloaded. The decoder is a local
 * WebAssembly module, no CDN.
 */
export function loadCarAsset(id, tier) {
  const url = carAssetUrl(id, tier);
  if (!assetCache.has(url)) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    assetCache.set(url, loader.loadAsync(url).catch((err) => {
      assetCache.delete(url); // allow a retry later
      throw err;
    }));
  }
  return assetCache.get(url);
}

/** Loads (once) and caches the reference V8 shown in the Oldsmobile's mechanics view. */
export function loadEngineAsset() {
  if (!enginePromise) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    enginePromise = loader.loadAsync(ENGINE_URL).catch((err) => {
      enginePromise = null;
      throw err;
    });
  }
  return enginePromise;
}

/**
 * Car paint as two layers, like the real thing: a coloured base (plain, or with metal flakes that make it
 * rougher and more metallic) under a hard, glossy clearcoat that gives the sharp reflections.
 * flakes = strength of the procedural flake normals (see addFlakes).
 */
export function paintParams(finish) {
  if (finish === 'solid') return { metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.035, flakes: 0 };
  return { metalness: 0.58, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.03, flakes: 0.12 };
}

/**
 * Metallic flakes without a texture: the base layer's normal is tilted by a random amount per tiny cell of
 * world space (about 3 mm). The clearcoat keeps its own smooth normal, so the reflections stay sharp while the
 * colour underneath sparkles. Where a cell is smaller than a pixel the effect fades out (no shimmering noise).
 */
function addFlakes(material) {
  const strength = { value: 0 };
  material.userData.flakes = strength;
  material.customProgramCacheKey = () => 'altamar-paint-flakes';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.flakeStrength = strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlakePos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFlakePos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFlakePos;
uniform float flakeStrength;
vec3 flakeHash( vec3 p ) {
  p = fract( p * vec3( 443.897, 441.423, 437.195 ) );
  p += dot( p, p.yxz + 19.19 );
  return fract( ( p.xxy + p.yxx ) * p.zyx );
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 cellPos = vFlakePos * 320.0;
  float footprint = length( fwidth( cellPos ) );
  float fade = 1.0 - smoothstep( 0.6, 1.6, footprint );
  if ( flakeStrength > 0.0 && fade > 0.0 ) {
    vec3 r = flakeHash( floor( cellPos ) ) * 2.0 - 1.0;
    normal = normalize( normal + r * flakeStrength * fade );
  }
}`);
  };
}

/** Number plate: a fictional plate drawn on a canvas (no real format, no real brand). */
function plateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2f3f5';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#15171a';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 122);
  ctx.fillStyle = '#15171a';
  ctx.font = 'bold 78px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ALTAMAR', 256, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const WHEELS = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'];
const BRAKES = ['Brake_FL', 'Brake_FR', 'Brake_RL', 'Brake_RR'];
const HEADLAMP = new THREE.Color('#fff0d8');
const TAILLAMP = new THREE.Color('#ff2216');

/**
 * @param {object} model   catalogue model ({ id, engine3d, specs })
 * @param {object} options { color: {hex, finish} }
 * @param {object} asset   the loaded glTF (from loadCarAsset)
 */
export function buildCar(model, options, asset) {
  const root = new THREE.Group();
  root.name = `car-${model.id}`;
  const carModel = asset.scene.clone(true); // geometry and textures are shared, materials are cloned below
  const shell = new THREE.Group();
  shell.add(carModel);
  root.add(shell);
  const find = (name) => carModel.getObjectByName(name);

  // ---------- materials: one copy per car, so two cars never share a colour ----------
  const owned = new Set();
  const own = (m) => { owned.add(m); return m; };
  // real glass: light passes through (transmission, slightly tinted) and the surface reflects with Fresnel
  const glass = own(new THREE.MeshPhysicalMaterial({
    color: '#8d9897', metalness: 0, roughness: 0.03, transmission: 1, thickness: 0, ior: 1.52,
    specularIntensity: 1, envMapIntensity: 1.2, side: THREE.DoubleSide,
  }));
  glass.name = 'glass';
  // The lamps: the material dedup in the pipeline left front and rear lamps sharing materials, so the group
  // is decided by the node name and each group gets its own copies (headlamps warm white, tail lamps red).
  const lampGroup = (o) => {
    for (let n = o; n && n !== carModel; n = n.parent) {
      if (n.name.startsWith('lamp_front')) return 'front';
      if (n.name.startsWith('lamp_rear')) return 'rear';
    }
    return null;
  };
  const copies = new Map();
  const lamps = { front: [], rear: [] };
  const cloneMaterial = (m, group) => {
    if (m.name === 'glass') return glass;
    const key = `${m.uuid}|${group ?? ''}`;
    if (!copies.has(key)) {
      const c = own(m.clone());
      if (group) {
        c.userData.source = m.name;
        c.name = `lamp-${group}`;
        lamps[group].push(c);
      }
      copies.set(key, c);
    }
    return copies.get(key);
  };
  const lampMeshes = [];
  carModel.traverse((o) => {
    if (!o.isMesh) return;
    const group = lampGroup(o);
    if (group) lampMeshes.push(o);
    o.material = Array.isArray(o.material) ? o.material.map((m) => cloneMaterial(m, group)) : cloneMaterial(o.material, group);
    if (o.material === glass) o.renderOrder = 2;
  });
  const mats = {};
  for (const m of owned) if (!mats[m.name]) mats[m.name] = m;
  const paint = mats.paint;
  if (paint) {
    // the paint carries only colour from the catalogue: no base texture, so every colour is clean
    paint.map = null;
    if (paint.normalMap) paint.normalScale.setScalar(Math.min(paint.normalScale.x, 0.3));
    addFlakes(paint);
  }
  if (mats.tyre) Object.assign(mats.tyre, { roughness: 0.88, metalness: 0 }).color.setScalar(0.02);
  if (mats.mirror) Object.assign(mats.mirror, { metalness: 1, roughness: 0.03 }).color.set('#d9dde2');
  const plateMap = plateTexture();
  if (mats.plate) Object.assign(mats.plate, { map: plateMap, roughness: 0.5, metalness: 0 }).color.set('#ffffff');
  for (const m of owned) m.needsUpdate = true;
  for (const m of lamps.front) {
    // headlamps: clear lens over a warm white source (the shared taillight texture would tint them red)
    m.emissiveMap = null;
    if (m.userData.source === 'lamp_rear') m.map = null;
    m.color.set('#e8e6e0');
    m.userData.glow = HEADLAMP.clone();
  }
  for (const m of lamps.rear) {
    if (m.emissive.getHex() === 0 || !m.emissiveMap) m.emissive.copy(TAILLAMP);
    m.userData.glow = m.emissive.clone();
  }

  // ---------- measurements (the prepared model is already oriented and grounded) ----------
  root.updateMatrixWorld(true);
  const boxOf = (obj) => new THREE.Box3().setFromObject(obj, true);
  const fullBox = boxOf(carModel);
  const c = fullBox.getCenter(new THREE.Vector3());
  shell.position.set(-c.x, -fullBox.min.y, -c.z); // safety net: centre on x/z, wheels at y = 0
  root.updateMatrixWorld(true);
  const box = fullBox.clone().translate(shell.position);
  const paintMeshes = [];
  carModel.traverse((o) => { if (o.isMesh && o.material === paint) paintMeshes.push(o); });
  const paintBox = new THREE.Box3();
  for (const m of paintMeshes) paintBox.union(boxOf(m));
  if (paintBox.isEmpty()) paintBox.copy(box);
  const L = box.max.x - box.min.x;
  const W = paintBox.max.z - paintBox.min.z; // body width, not the mirrors
  const height = paintBox.max.y; // the body, not an aerial

  const wheelRoots = WHEELS.map(find).filter(Boolean);
  const brakeRoots = BRAKES.map(find).filter(Boolean);
  const wheelPos = (n) => n.getWorldPosition(new THREE.Vector3());
  const front = wheelRoots.filter((w) => wheelPos(w).x > 0);
  const rear = wheelRoots.filter((w) => wheelPos(w).x <= 0);
  const avg = (list, k) => list.reduce((s, w) => s + wheelPos(w)[k], 0) / Math.max(1, list.length);
  const xF = avg(front, 'x');
  const xR = avg(rear, 'x');
  const wheelFR = find('Wheel_FR') ?? wheelRoots[0];
  const wheelBox = wheelFR ? boxOf(wheelFR) : new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(0.6, 0.6, 0.2));
  const R = (wheelBox.max.y - wheelBox.min.y) / 2;
  const body = { length: L, wheelbase: xF - xR, wheelR: R, width: W };

  // ---------- mechanics: the model's real wheels, brakes and lamps (and the reference V8 on the Oldsmobile) ----------
  const lightRoots = lampMeshes;
  const mech = buildMechanics({ L, W, wheelRoots, brakeRoots, lightRoots });
  mech.group.visible = false;
  root.add(mech.group);

  // ---------- hotspots ----------
  // headlamp: the front lamp furthest to the right (+z); models with one mesh for both sides use its edge
  let headBox = null;
  for (const m of lampMeshes) {
    if (lampGroup(m) !== 'front') continue;
    const b = boxOf(m);
    if (!headBox || b.getCenter(new THREE.Vector3()).z > headBox.getCenter(new THREE.Vector3()).z) headBox = b;
  }
  headBox ??= new THREE.Box3(new THREE.Vector3(L / 2 - 0.2, 0.5, 0.4), new THREE.Vector3(L / 2, 0.7, 0.6));
  const headCentre = headBox.getCenter(new THREE.Vector3());
  const headPos = Math.abs(headCentre.z) > 0.15
    ? new THREE.Vector3(headBox.max.x, headCentre.y, headCentre.z)
    : new THREE.Vector3(headBox.max.x - 0.02, headCentre.y, headBox.max.z * 0.72);
  // engine: on the engine lid (rear deck on the 911, bonnet on the others), height found by a ray
  const ray = new THREE.Raycaster();
  const surfaceY = (x, z = 0) => {
    ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(paintMeshes.length ? paintMeshes : [carModel], true)[0];
    return hit ? hit.point.y : height * 0.7;
  };
  const rearEngine = model.specs?.engine === 'flat6turbo';
  const xEngine = rearEngine ? (xR + box.min.x) / 2 - 0.05 : xF + 0.1;
  const yEngine = surfaceY(xEngine);
  const sideZ = Math.abs(wheelPos(wheelFR ?? new THREE.Object3D()).z) + 0.14;
  const hotspots = [
    { id: 'headlights', position: headPos.add(new THREE.Vector3(0.03, 0, 0.015)),
      normal: new THREE.Vector3(1, 0, 0.5).normalize(),
      view: { position: [L / 2 + 2.3, height * 0.55 + 0.4, 1.9], target: [L / 2 - 0.3, height * 0.45, 0.35] } },
    { id: 'wheels', position: new THREE.Vector3(xF, R + 0.02, sideZ), normal: new THREE.Vector3(0, 0, 1),
      view: { position: [xF + 0.6, R + 0.55, 2.8], target: [xF, R, 0.6] } },
    { id: 'engine', position: new THREE.Vector3(xEngine, yEngine + 0.02, 0),
      normal: new THREE.Vector3(rearEngine ? -0.3 : 0.3, 1, 0).normalize(),
      view: rearEngine
        ? { position: [box.min.x - 2.0, yEngine + 1.5, 1.4], target: [xEngine, yEngine - 0.1, 0] }
        : { position: [box.max.x + 2.0, yEngine + 1.5, 1.4], target: [xEngine, yEngine - 0.1, 0] } },
  ];

  // ---------- options ----------
  let lite = false; // low quality tier: no transmission (see setQuality)
  let lastColor = options.color;
  const setColor = (color) => {
    if (!paint || !color) return;
    lastColor = color;
    paint.color.set(color.hex);
    const { flakes, ...params } = paintParams(color.finish);
    Object.assign(paint, params);
    if (paint.userData.flakes) paint.userData.flakes.value = flakes;
    paint.needsUpdate = true;
  };
  /**
   * 'low' swaps the costliest physical feature for a cheap look-alike: the glass stops refracting the
   * scene behind it (transmission needs an extra render of the whole scene every frame) and becomes a plain
   * transparent tinted surface.
   */
  const setQuality = (level) => {
    const nextLite = level === 'low';
    if (nextLite === lite) return;
    lite = nextLite;
    glass.transmission = lite ? 0 : 1;
    glass.transparent = lite;
    glass.opacity = lite ? 0.34 : 1;
    glass.depthWrite = !lite;
    glass.needsUpdate = true;
    setColor(lastColor);
  };
  setColor(options.color);

  const ownMeshes = new Set();
  for (const r of [...wheelRoots, ...brakeRoots, ...lampMeshes, mech.group]) r.traverse((o) => { if (o.isMesh) ownMeshes.add(o); });
  const nothingHidden = new THREE.Group(); // these models have no separate cabin to hide in the x-ray view
  root.add(nothingHidden);

  return {
    root,
    body,
    model,
    hotspots,
    interiorView: null,
    parts: mech.parts,
    mechanicsGroup: mech.group,
    bodyGroup: shell,
    interiorGroup: nothingHidden,
    size: { length: L, height, width: W },
    centre: new THREE.Vector3(0, height * 0.42, 0),
    wheelStyle: options.wheels,
    setColor,
    setQuality,
    // one original wheel and interior per model: nothing to swap
    setInterior() {},
    setWheels() {},
    setRoof() {},
    setLights(on) {
      // classic cars have no daytime running lights: off is a faint residual glow, on is full beams
      for (const m of lamps.front) { m.emissive.copy(m.userData.glow); m.emissiveIntensity = on ? 5 : 0.06; }
      for (const m of lamps.rear) { m.emissive.copy(m.userData.glow); m.emissiveIntensity = on ? 3 : 0.35; }
    },
    /** Oldsmobile only: the reference V8 is added the first time the mechanics view opens (see viewer.js). */
    needsEngine: Boolean(model.engine3d),
    engineRig: null,
    attachEngine(engineAsset) {
      if (!this.engineRig) this.engineRig = mech.addEngine(engineAsset.scene.clone(true));
    },
    /** What the camera must frame in the mechanics view (car coordinates), engine stand included. */
    mechanicsBox() {
      const b = new THREE.Box3(new THREE.Vector3(-L / 2, 0, -W / 2), new THREE.Vector3(L / 2, height, W / 2));
      if (model.engine3d) b.union(mech.engineFootprint());
      return b;
    },
    /** Everything that turns into "x-ray glass" in the mechanics view: the body shell. */
    xrayMeshes() {
      const list = [];
      shell.traverse((o) => { if (o.isMesh && !ownMeshes.has(o)) list.push(o); });
      return list;
    },
    dispose() {
      // geometry and textures belong to the cached model (shared by every car); only our own copies go
      for (const m of owned) m.dispose();
      plateMap.dispose();
      mech.dispose();
    },
  };
}
