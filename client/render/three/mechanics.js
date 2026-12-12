// Parts shown in the "mechanics" view of the old realtime viewer (offline only; see car.js). The turntable
// renders never open it; the exploded Ford of the site is client/src/despiece.
//
// Every part is a real piece of a third-party model, never a procedural stand-in for a real component:
//  - wheels, brakes (where the car model has them) and lamps are nodes of the car model itself (car.js);
//  - the Oldsmobile also shows a separate third-party V8 ("Naturally Aspirated 454 cid V8" by Jorma Rysky,
//    CC BY 4.0, see CREDITS.md) on a workshop stand next to the car, labelled in the UI as a REFERENCE V8:
//    it is a Chevrolet-style big block, not the Oldsmobile 350 Rocket that the real car had.
// Car models without an engine inside showed only what the model has.
//
// Every part is a THREE.Group or mesh (the "root"); a part can have several roots (e.g. four wheels). Each
// root remembers its resting position (`base`) and an `offset`; the explode slider moves it to base + offset * t.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Parts of the reference V8, in display order. */
export const ENGINE_PARTS = ['block', 'carburettor', 'airFilter', 'ignition', 'exhaust', 'accessories', 'radiator', 'transmission', 'engineOther'];

/** Which models have separate brake nodes (disc and calliper) inside the wheels. */
const HAS_BRAKES = new Set(['bmw-m3-e30']);

/** The parts the mechanics view lists for a model (the same ids buildMechanics creates). */
export function partsFor(model) {
  if (!model) return [];
  return ['wheels', ...(HAS_BRAKES.has(model.id) ? ['brakes'] : []), 'lights', ...(model.engine3d ? ENGINE_PARTS : [])];
}

/**
 * Builds the parts for one car.
 * Returns { group, parts, addEngine, engineFootprint, dispose }; parts is a Map id -> { id, roots: [{ obj, base, offset }], meshes: [] }.
 */
export function buildMechanics({ L, W, wheelRoots, brakeRoots, lightRoots }) {
  const group = new THREE.Group();
  group.name = 'mechanics';
  const parts = new Map();
  const owned = [];
  const own = (x) => { owned.push(x); return x; };

  // ---------- materials for the engine stand ----------
  const phys = (o) => own(new THREE.MeshPhysicalMaterial(o));
  const M = {
    darkSteel: phys({ color: '#3c4047', metalness: 0.9, roughness: 0.42 }),
    rubber: phys({ color: '#141518', metalness: 0, roughness: 0.82 }),
    stand: phys({ color: '#c8452e', metalness: 0.3, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
  };
  const mesh = (geo, mat) => new THREE.Mesh(own(geo), mat);
  const rbox = (w, h, d, mat, r = Math.min(w, h, d) * 0.18) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
  const cyl = (r, len, mat, axis = 'z', seg = 48, r2 = r) => {
    const m = mesh(new THREE.CylinderGeometry(r, r2, len, seg), mat);
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    return m;
  };

  const addPart = (id, roots) => {
    if (!roots.length) return;
    const entry = { id, roots: [], meshes: [] };
    for (const { obj, offset, attach = true } of roots) {
      if (attach) group.add(obj);
      entry.roots.push({ obj, base: obj.position.clone(), offset: new THREE.Vector3(...offset) });
      obj.traverse((o) => { if (o.isMesh) { o.userData.partId = id; entry.meshes.push(o); } });
    }
    parts.set(id, entry);
  };

  // --- wheels, brakes and lamps: real nodes of the car model, already in the car ----------------------
  const side = (obj) => Math.sign(obj.getWorldPosition(new THREE.Vector3()).z) || 1;
  addPart('wheels', wheelRoots.map((obj) => ({ obj, offset: [0, 0, side(obj) * 0.85], attach: false })));
  addPart('brakes', brakeRoots.map((obj) => ({ obj, offset: [0, 0, side(obj) * 0.5], attach: false })));
  addPart('lights', lightRoots.map((obj) => {
    const x = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()).x;
    return { obj, offset: [x > 0 ? 0.45 : -0.45, 0.12, 0], attach: false };
  }));

  /**
   * Oldsmobile only: puts the reference V8 (a third-party model, loaded only when the mechanics view opens) on
   * a workshop stand in front of the car, never inside it: it is a reference engine, not this car's own.
   * Its nodes are grouped into parts.
   */
  function addEngine(engineScene) {
    const rig = new THREE.Group();
    rig.name = 'engine-stand';
    // the stand: a low steel cradle on four castors, with a pad under the sump and one under the gearbox
    const stand = new THREE.Group();
    const rail = (len, axis) => rbox(axis === 'x' ? len : 0.05, 0.05, axis === 'x' ? 0.05 : len, M.stand, 0.008);
    for (const z of [-0.26, 0.26]) { const r = rail(1.7, 'x'); r.position.set(-0.12, 0.13, z); stand.add(r); }
    for (const x of [-0.95, 0.15, 0.7]) { const r = rail(0.57, 'z'); r.position.set(x, 0.13, 0); stand.add(r); }
    for (const [x, h] of [[0.15, 0.06], [-0.55, 0.08]]) {
      const post = rbox(0.12, h, 0.3, M.darkSteel, 0.01);
      post.position.set(x, 0.155 + h / 2, 0);
      stand.add(post);
    }
    for (const x of [-0.95, 0.7]) {
      for (const z of [-0.26, 0.26]) {
        const fork = rbox(0.04, 0.05, 0.05, M.darkSteel, 0.006);
        fork.position.set(x, 0.08, z);
        const castor = cyl(0.045, 0.03, M.rubber, 'z', 32);
        castor.position.set(x, 0.045, z);
        stand.add(fork, castor);
      }
    }
    rig.add(stand);
    // a soft shadow on the floor under the stand
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const grad = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.25)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = own(new THREE.CanvasTexture(shadowCanvas));
    const shadow = mesh(new THREE.PlaneGeometry(2.4, 1.0), own(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(-0.12, 0.008, 0);
    rig.add(shadow);

    // the engine stands on the pads; its own origin is centred on x/z with the lowest point at y = 0
    const engine = engineScene;
    engine.position.y = 0.19;
    rig.add(engine);
    rig.position.set(ENGINE_STAND.x(L), 0, ENGINE_STAND.z(W));
    rig.rotation.y = ENGINE_STAND.rotation;
    group.add(rig);
    rig.updateMatrixWorld(true);

    // one material copy per part, so highlighting one part does not light up the whole engine
    const byPart = new Map();
    engine.traverse((o) => {
      if (!o.isMesh) return;
      const id = enginePartOf(o.name);
      if (!byPart.has(id)) byPart.set(id, []);
      byPart.get(id).push(o);
    });
    for (const [id, meshes] of byPart) {
      const copies = new Map();
      const roots = [];
      for (const [i, sideMeshes] of splitSides(id, meshes).entries()) {
        const root = new THREE.Group();
        root.name = `${id}-${i}`;
        const box = new THREE.Box3();
        for (const m of sideMeshes) box.expandByObject(m);
        rig.add(root);
        root.position.copy(rig.worldToLocal(box.getCenter(new THREE.Vector3())));
        rig.updateMatrixWorld(true);
        for (const m of sideMeshes) {
          if (!copies.has(m.material)) copies.set(m.material, own(m.material.clone()));
          m.material = copies.get(m.material);
          root.attach(m);
        }
        const off = ENGINE_OFFSETS[id] ?? [0, 0.3, 0];
        roots.push({ obj: root, offset: Array.isArray(off[0]) ? off[i] : off, attach: false });
      }
      addPart(id, roots);
      parts.get(id).onStand = true; // the viewer looks at these from the far side of the stand
    }
    return rig;
  }

  return {
    group,
    parts,
    addEngine,
    /** Where the engine stand will be (known before the engine is loaded, so the camera can frame it). */
    engineFootprint() {
      const c = new THREE.Vector3(ENGINE_STAND.x(L), ENGINE_SIZE.height / 2, ENGINE_STAND.z(W));
      const turned = Math.abs(Math.sin(ENGINE_STAND.rotation)) > 0.5;
      const size = new THREE.Vector3(turned ? ENGINE_SIZE.width : ENGINE_SIZE.length, ENGINE_SIZE.height, turned ? ENGINE_SIZE.length : ENGINE_SIZE.width);
      return new THREE.Box3().setFromCenterAndSize(c, size);
    },
    dispose() { for (const x of owned) x.dispose(); },
  };
}

// ---------- the reference V8 (Oldsmobile) ----------
// Where the stand goes, relative to the car (front = +x): in front of the bumper, turned so the camera's
// default three-quarter view sees the pulleys, the radiator and one bank of the engine.
const ENGINE_STAND = { x: (L) => L / 2 + 1.05, z: () => 0.2, rotation: -Math.PI / 2 };
// engine + gearbox on the stand (metres, engine frame): 1.93 long, 0.72 wide, 1.04 tall plus the 0.19 stand
const ENGINE_SIZE = { length: 1.95, width: 0.75, height: 1.25 };

// Node name -> part. Only parts that the model's own names identify with certainty get a name and a text;
// the few pieces whose purpose is not clear from the model stay in "engineOther" (no invented labels).
export const ENGINE_GROUPS = [
  ['block', /^SM_Block/],
  ['carburettor', /^SM_(Carburettor|Accelerator_Wire)$/],
  ['airFilter', /^SM_AirFilter$/],
  ['ignition', /^SM_(V8_Distributor|Coil|V8_SparkWires|HeiModuletoCoil_Wire)$/],
  ['exhaust', /^SM_Exhaust_Manifold_/],
  ['accessories', /^SM_(Alternator|Alternator_Pulley|Crankshaft_Pulley|WaterPump_Mechanical|Waterpump_Pulley|Waterpump_Alternator_Belt|Steering_Pump|Steering_Pump_belt|Steering_Pump_Pulley|Steering_Pump_Wires)$/],
  ['radiator', /^SM_(Radiator|Radiator_Fan|Radiator_fan|Radiator_Fan_Wires|Radiator_Pipe_In|Radiator_Pipe_Out|Transcooler|Transcooler_Pipes|PipeClamp|PipeClamp_2)$/],
  ['transmission', /^SM_Gearbox/],
];

// Explode offsets in the engine's own frame (+x = front, +z = the right-hand bank). The block stays put.
export function enginePartOf(nodeName) {
  return ENGINE_GROUPS.find(([, re]) => re.test(nodeName))?.[0] ?? 'engineOther';
}

const ENGINE_OFFSETS = {
  block: [0, 0, 0],
  carburettor: [0, 0.42, 0],
  airFilter: [0, 0.62, 0],
  ignition: [-0.3, 0.3, 0],
  exhaust: [[0, -0.02, -0.42], [0, -0.02, 0.42]],
  accessories: [0.42, 0.05, 0],
  radiator: [0.85, 0.08, 0],
  transmission: [-0.62, 0, 0],
  engineOther: [-0.3, 0.3, -0.5],
};

/** The two exhaust manifolds move apart, one to each side; other parts move as one piece. */
function splitSides(id, meshes) {
  if (id !== 'exhaust') return [meshes];
  return [meshes.filter((m) => /Left/.test(m.name)), meshes.filter((m) => !/Left/.test(m.name))].filter((l) => l.length);
}
