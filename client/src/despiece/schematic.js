// The exploded view of the Volkswagen XL Sport's drivetrain: an illustrative schematic built here, in code, from
// plain three.js shapes (no downloaded model, no textures, no decoder: the page's Content-Security-Policy needs no
// exception). It shows the architecture Volkswagen describes, not a replica: a 90° V-twin (two cylinders, each with
// piston, connecting rod, barrel and a DOHC head with its two camshafts) on a common crankshaft and crankcase, a
// simple intake and exhaust, the intermediate gearbox (1.86) and the 7-speed DSG as labelled blocks, and the drive
// to the rear axle (mid engine, rear-wheel drive). This module and three are a lazy chunk, loaded when the visitor
// opens the exploded view; frames are drawn only when something changes (or while "running" is on).
//
// Craft: chamfered and rounded forms (extruded outlines with a bevel, lathed barrels and pistons), crank webs with
// counterweights, con-rods with their big-end bolts, cam covers, a toothed gear pair in the intermediate gearbox and
// clutch discs in the DSG. The barrels have flanges and a coolant outlet but no cooling fins: the Superquadro is
// liquid-cooled, so fins would be false. Light: a soft studio environment, ambient occlusion (GTAO), thin outlines and
// one accent colour for the selected part. The camera fits the whole assembly on screen at every separation step.
//
// Coordinates: +x forward, +y up, +z to the right; the crankshaft turns about z at the origin.
import {
  ACESFilmicToneMapping, AmbientLight, Box3, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, EdgesGeometry, ExtrudeGeometry, Group, HemisphereLight, LatheGeometry, LineBasicMaterial,
  LineSegments, MathUtils, Mesh, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Raycaster, SRGBColorSpace, Scene, ShadowMaterial, Shape, TorusGeometry, TubeGeometry, Vector2,
  Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PART_IDS } from './parts.js';

const ACCENT = new Color('#d4b26a');
const EDGE = new Color('#dfe3ea');
const S45 = Math.SQRT1_2;

// the two cylinders, 90° apart, each 45° off the vertical; a small offset along the crank so the rods sit side by side
const CYLINDERS = [
  { key: 'front', axis: new Vector3(S45, S45, 0), side: new Vector3(S45, -S45, 0), phase: Math.PI / 4, z: -0.045 },
  { key: 'rear', axis: new Vector3(-S45, S45, 0), side: new Vector3(S45, S45, 0), phase: -Math.PI / 4, z: 0.045 },
];
const CRANK = 0.1; // crank radius
const ROD = 0.34; // connecting rod, centre to centre
const DECK = 0.22; // where each barrel starts, along its axis
const HEAD = [0.64, 0.8]; // head, along the axis
const CAM = 0.84; // camshafts, along the axis

// how far each piece travels when the engine comes apart: a fixed offset, or a distance along its own cylinder
const EXPLODE = {
  crankcase: [0, -0.6, 0],
  crankshaft: [0, 0, 0],
  rods: 0.16,
  pistons: 0.42,
  barrels: 0.74,
  heads: 1.04,
  camshafts: 1.34,
  intake: [0, 1.55, 0],
  exhaust: [0.1, -0.4, -0.55],
  intermediate: [0, -0.05, 0.62],
  dsg: [-0.55, -0.05, 0.25],
  axle: [-0.95, -0.15, 0],
};

const smooth = (t) => t * t * (3 - 2 * t);

// ---- shapes: chamfered and rounded forms instead of raw boxes -----------------------------------------------------

/** A rounded rectangle centred on the origin. */
function roundedRect(w, h, r) {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A box (w along x, h along y, d along z) with rounded vertical corners and chamfered top and bottom edges. */
function softBox(w, h, d, { round = 0.05, chamfer = 0.018 } = {}) {
  const c = Math.min(chamfer, w / 4, h / 4, d / 4);
  const geo = new ExtrudeGeometry(roundedRect(w - 2 * c, h - 2 * c, round), {
    depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1, curveSegments: 5,
  });
  geo.translate(0, 0, -(d - 2 * c) / 2);
  return geo;
}

/** A flat plate from a shape, `depth` thick along z and centred on z = 0, with a small chamfer. */
function plate(shape, depth, chamfer = 0.008, curveSegments = 24) {
  const c = Math.min(chamfer, depth / 3);
  const geo = new ExtrudeGeometry(shape, {
    depth: depth - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c * 0.8, bevelSegments: 1, curveSegments,
  });
  geo.translate(0, 0, -(depth - 2 * c) / 2);
  return geo;
}

/** A spur gear outline: `teeth` trapezoidal teeth between the root and tip radii, with a bore. */
function gearShape(teeth, tip, root, bore) {
  const s = new Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [[root, a], [tip, a + step * 0.18], [tip, a + step * 0.46], [root, a + step * 0.64]];
    pts.forEach(([r, t], k) => {
      const x = r * Math.cos(t);
      const y = r * Math.sin(t);
      if (i === 0 && k === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
  }
  s.closePath();
  const hole = new Shape();
  hole.absarc(0, 0, bore, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

/** A crank web: the counterweight opposite the crank pin and the lobe that carries the pin (at +y). */
function crankWebShape() {
  const s = new Shape();
  const R = 0.165;
  const a0 = MathUtils.degToRad(200);
  const a1 = MathUtils.degToRad(340);
  s.moveTo(R * Math.cos(a0), R * Math.sin(a0));
  s.absarc(0, 0, R, a0, a1, false);
  s.lineTo(0.068, CRANK);
  s.absarc(0, CRANK, 0.068, 0, Math.PI, false);
  s.closePath();
  return s;
}

/** A connecting rod seen from the side: big end at the origin, small end at +ROD, a tapered beam between. */
function rodShape() {
  const s = new Shape();
  s.moveTo(-0.05, 0.043);
  s.lineTo(-0.024, ROD - 0.032);
  s.absarc(0, ROD, 0.04, Math.PI + 0.927, Math.PI * 2 - 0.927, true);
  s.lineTo(0.05, 0.043);
  s.absarc(0, 0, 0.066, 0.71, Math.PI - 0.71, true);
  s.closePath();
  return s;
}

/** A cam lobe: a base circle with one rounded nose. */
function lobeShape() {
  const s = new Shape();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = 0.036 + 0.024 * Math.max(0, Math.cos(a)) ** 3;
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a)); else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  return s;
}

/** Piston-pin distance from the crank axis for crank angle `theta` (radians, measured from the cylinder axis). */
export function pistonDistance(theta, r = CRANK, l = ROD) {
  const s = Math.sin(theta);
  return r * Math.cos(theta) + Math.sqrt(l * l - r * r * s * s);
}

/** The GPU's name, when the browser tells it. */
function gpuName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    return '';
  }
}

/** A CPU renderer (no usable GPU): the section shows the still picture instead. */
export function isSoftwareRenderer(gpu = '') {
  return /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(gpu);
}

/** Probes WebGL without keeping a context: 'ok', 'software' or 'none'. */
export function probeWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'none';
    const verdict = isSoftwareRenderer(gpuName(gl)) ? 'software' : 'ok';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return verdict;
  } catch {
    return 'none';
  }
}

// brushed-metal greys, darker for the castings and the gearbox housings
const FINISH = {
  crankcase: ['#3b4049', 0.55, 0.52],
  crankshaft: ['#a4aab3', 0.95, 0.3],
  rods: ['#b3b9c1', 0.95, 0.28],
  pistons: ['#cfd3d8', 0.9, 0.32],
  barrels: ['#7f868f', 0.85, 0.4],
  heads: ['#5d636c', 0.8, 0.42],
  camshafts: ['#c0c5cc', 0.95, 0.26],
  intake: ['#454a53', 0.5, 0.58],
  exhaust: ['#8b9099', 0.95, 0.24],
  intermediate: ['#2c3138', 0.6, 0.5],
  dsg: ['#2c3138', 0.6, 0.5],
  axle: ['#959aa3', 0.9, 0.32],
};

export class SchematicViewer {
  /**
   * @param {HTMLElement} host   element the canvas goes into (sized by CSS)
   * @param {object} opts        { labels: { id: text }, onSelect(id|null), onLost(), onReady(), reducedMotion }
   */
  constructor(host, opts) {
    this.host = host;
    this.opts = opts;
    this.parts = new Map(); // id -> { group, materials, meshes, edges, pieces: [{ node, base, dir }] }
    this.explode = 0;
    this.explodeTarget = 0;
    this.selected = null;
    this.running = false;
    this.theta = 0.6; // crank angle, so the still pose shows the two pistons at different heights
    this.pending = false;
    this.disposed = false;
    this.disposables = [];

    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer = renderer;
    const canvas = renderer.domElement;
    canvas.className = 'despiece-canvas';
    host.appendChild(canvas);
    this.onLost = (e) => { e.preventDefault(); this.lost = true; opts.onLost?.(); };
    canvas.addEventListener('webglcontextlost', this.onLost);

    // labels drawn over the canvas, placed by projecting a point of their part every frame
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'schem-labels';
    this.labelLayer.setAttribute('aria-hidden', 'true');
    host.appendChild(this.labelLayer);
    this.labels = new Map(); // id -> { el, anchor: Vector3 (in the part's group) }
    this.leaders = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.leaders.setAttribute('class', 'schem-leaders');
    this.labelLayer.appendChild(this.leaders);

    this.scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    this.scene.environment = this.envTarget.texture;
    // soft studio light: the room environment for the reflections, a broad sky/floor fill, one soft key that casts
    // the contact shadows and a cool rim to separate the dark castings from the backdrop
    this.scene.environmentIntensity = 0.85;
    this.scene.add(new AmbientLight(0xdfe6ff, 0.12));
    this.scene.add(new HemisphereLight(0xe8eefc, 0x2a2622, 0.55));
    const key = new DirectionalLight(0xfff3e2, 1.6);
    key.position.set(2.5, 6, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -3; key.shadow.camera.right = 3; key.shadow.camera.top = 3; key.shadow.camera.bottom = -3;
    key.shadow.radius = 9;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.01;
    this.scene.add(key);
    const rim = new DirectionalLight(0x9fb6ff, 0.8);
    rim.position.set(-4, 2.5, -3);
    this.scene.add(rim);

    const floorGeo = new PlaneGeometry(14, 14);
    const floorMat = new ShadowMaterial({ opacity: 0.38 });
    const floor = new Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.1;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.disposables.push(floorGeo, floorMat);

    this.camera = new PerspectiveCamera(30, 1, 0.1, 100);
    // ambient occlusion (ground-truth AO) over the lit render, then tone mapping and sRGB in the output pass; the
    // canvas keeps its transparency, so the stage's own backdrop shows through
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new GTAOPass(this.scene, this.camera, 2, 2, undefined, { radius: 0.22, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 16 });
    this.ao.blendIntensity = 0.9;
    this.composer.addPass(this.ao);
    this.composer.addPass(new OutputPass());
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !opts.reducedMotion;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 14;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    // the camera follows the separation (closer when assembled) until the visitor turns or zooms it themselves
    this.userView = false;
    let interacting = false;
    this.controls.addEventListener('start', () => { interacting = true; });
    this.controls.addEventListener('end', () => { interacting = false; });
    this.controls.addEventListener('change', () => { if (interacting) this.userView = true; this.requestRender(); });
    // a plain mouse wheel keeps scrolling the page (no scroll trap); Ctrl + wheel and trackpad pinch zoom
    this.onWheel = (e) => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); };
    host.addEventListener('wheel', this.onWheel, { capture: true });

    // a click (not a drag) picks the part under the pointer
    this.ray = new Raycaster();
    let down = null;
    this.onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
    this.onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
      down = null;
      const id = this.pick(e.clientX, e.clientY);
      this.select(id);
      opts.onSelect?.(id);
    };
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);

    this.root = new Group();
    this.scene.add(this.root);
    this.build();
    this.setLabels(opts.labels ?? {});
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.frame();
    this.resize();
    this.apply();
    queueMicrotask(() => { if (!this.disposed) opts.onReady?.(); });
  }

  // ---- building the schematic --------------------------------------------------------------------------------

  part(id) {
    if (!this.parts.has(id)) {
      const [color, metalness, roughness] = FINISH[id];
      const material = new MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1 });
      const edgeMaterial = new LineBasicMaterial({ color: EDGE, transparent: true, opacity: 0.26, depthWrite: false });
      const group = new Group();
      group.name = id;
      this.root.add(group);
      this.parts.set(id, { group, material, edgeMaterial, meshes: [], pieces: [] });
    }
    return this.parts.get(id);
  }

  /**
   * Adds a shape to a part: `geometry` placed by `setup(mesh)`, inside a piece that moves as a unit when the
   * engine comes apart (`dir`: the cylinder axis for the pieces of a cylinder, null for a fixed offset).
   */
  add(id, geometry, setup, { piece = null, dir = null, edges = 24 } = {}) {
    const p = this.part(id);
    let node = piece;
    if (!node) {
      node = new Group();
      p.group.add(node);
      p.pieces.push({ node, base: new Vector3(), dir });
    }
    const mesh = new Mesh(geometry, p.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.part = id;
    setup?.(mesh);
    node.add(mesh);
    p.meshes.push(mesh);
    if (edges) {
      const edgeGeo = new EdgesGeometry(geometry, edges);
      const lines = new LineSegments(edgeGeo, p.edgeMaterial);
      lines.raycast = () => {};
      mesh.add(lines);
      this.disposables.push(edgeGeo);
    }
    this.disposables.push(geometry);
    return { mesh, node };
  }

  /** A group for one piece of a part (moves as a unit;  scales how far it travels). */
  piece(id, dir = null, mult = 1) {
    const p = this.part(id);
    const node = new Group();
    p.group.add(node);
    p.pieces.push({ node, base: new Vector3(), dir, mult });
    return node;
  }

  build() {
    const along = (cyl, d, extraZ = 0) => cyl.axis.clone().multiplyScalar(d).setZ(cyl.z + extraZ);
    // a cylinder geometry (y-up) turned to lie along a direction
    const orient = (mesh, dir) => mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());

    // crankcase: one casting under both cylinders, with a V-shaped top that meets the two barrels
    const shape = new Shape();
    shape.moveTo(0, 0.311);
    shape.lineTo(0.33, -0.019);
    shape.lineTo(0.33, -0.2);
    shape.quadraticCurveTo(0.33, -0.37, 0.18, -0.37);
    shape.lineTo(-0.18, -0.37);
    shape.quadraticCurveTo(-0.33, -0.37, -0.33, -0.2);
    shape.lineTo(-0.33, -0.019);
    shape.lineTo(0, 0.311);
    const caseGeo = new ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 12 });
    caseGeo.translate(0, 0, -0.2);
    this.add('crankcase', caseGeo, null, { edges: 35 });

    // crankshaft: main journals along z, two counterweighted webs and the crank pin both rods share; turns as a whole
    const crank = this.piece('crankshaft');
    this.crank = new Group();
    crank.add(this.crank);
    this.add('crankshaft', new CylinderGeometry(0.045, 0.045, 0.86, 28), (m) => { m.rotation.x = Math.PI / 2; }, { piece: this.crank, edges: 0 });
    for (const z of [-0.13, 0.13]) {
      this.add('crankshaft', plate(crankWebShape(), 0.045, 0.01, 28), (m) => { m.position.z = z; }, { piece: this.crank, edges: 40 });
    }
    this.add('crankshaft', new CylinderGeometry(0.04, 0.04, 0.3, 24), (m) => { m.rotation.x = Math.PI / 2; m.position.set(0, CRANK, 0); }, { piece: this.crank, edges: 0 });
    for (const z of [-0.43, 0.43]) {
      this.add('crankshaft', new CylinderGeometry(0.07, 0.07, 0.03, 32), (m) => { m.rotation.x = Math.PI / 2; m.position.set(0, 0, z); }, { piece: this.crank });
    }

    // a section turned about y (r, y pairs): the barrels, the pistons, the silencer
    const lathe = (pts, segments = 56) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), segments);
    const half = (HEAD[0] - DECK) / 2;

    this.moving = [];
    for (const cyl of CYLINDERS) {
      // barrel: a smooth sleeve with a flange at each end, and the coolant outlet on its outer side (the engine is
      // liquid-cooled, so no cooling fins are drawn)
      this.add('barrels', lathe([
        [0.172, -half], [0.236, -half], [0.236, -half + 0.026], [0.207, -half + 0.04],
        [0.207, half - 0.04], [0.236, half - 0.026], [0.236, half], [0.172, half], [0.172, -half],
      ]), (m) => {
        orient(m, cyl.axis);
        m.position.copy(along(cyl, (DECK + HEAD[0]) / 2));
      }, { dir: cyl.axis, edges: 30 });
      const out = cyl.key === 'front' ? cyl.side.clone() : cyl.side.clone().negate();
      this.add('barrels', new CylinderGeometry(0.026, 0.03, 0.09, 20), (m) => {
        orient(m, out);
        m.position.copy(along(cyl, 0.5)).addScaledVector(out, 0.245);
      }, { piece: this.parts.get('barrels').pieces.at(-1).node });

      // head (rounded casting), its two camshafts (DOHC: one per row, along the crank) and the cam cover on top,
      // which comes off last
      const head = this.piece('heads', cyl.axis);
      this.add('heads', softBox(0.5, HEAD[1] - HEAD[0], 0.44, { round: 0.06, chamfer: 0.02 }), (m) => {
        orient(m, cyl.axis);
        m.position.copy(along(cyl, (HEAD[0] + HEAD[1]) / 2));
      }, { piece: head, edges: 40 });
      const cover = this.piece('heads', cyl.axis, 1.62);
      this.add('heads', softBox(0.42, 0.11, 0.38, { round: 0.09, chamfer: 0.03 }), (m) => {
        orient(m, cyl.axis);
        m.position.copy(along(cyl, HEAD[1] + 0.07));
      }, { piece: cover, edges: 40 });
      const cams = this.piece('camshafts', cyl.axis);
      cyl.cams = [];
      for (const s of [-0.11, 0.11]) {
        const centre = along(cyl, CAM).add(cyl.side.clone().multiplyScalar(s));
        const shaft = new Group();
        shaft.position.copy(centre);
        cams.add(shaft);
        this.add('camshafts', new CylinderGeometry(0.026, 0.026, 0.52, 20), (m) => { m.rotation.x = Math.PI / 2; }, { piece: shaft, edges: 0 });
        for (const z of [-0.2, 0.2]) {
          this.add('camshafts', plate(lobeShape(), 0.035, 0.006, 32), (m) => { m.position.z = z; }, { piece: shaft, edges: 40 });
        }
        this.add('camshafts', plate(gearShape(24, 0.062, 0.054, 0.02), 0.014, 0.003), (m) => { m.position.z = 0.25; }, { piece: shaft, edges: 0 });
        cyl.cams.push(shaft);
      }

      // piston (crown, ring grooves, skirt) and connecting rod: placed by the crank angle (see pose())
      const pistons = this.piece('pistons', cyl.axis);
      cyl.piston = new Group();
      pistons.add(cyl.piston);
      this.add('pistons', lathe([
        [0, -0.035], [0.155, -0.035], [0.17, -0.025], [0.17, 0.045], [0.162, 0.049], [0.162, 0.055], [0.17, 0.059],
        [0.17, 0.064], [0.162, 0.068], [0.162, 0.074], [0.17, 0.078], [0.17, 0.088], [0.152, 0.098], [0, 0.102],
      ]), null, { piece: cyl.piston, edges: 30 });
      this.add('pistons', new CylinderGeometry(0.022, 0.022, 0.22, 16), (m) => { m.rotation.x = Math.PI / 2; }, { piece: cyl.piston, edges: 0 });
      orient(cyl.piston, cyl.axis);

      const rods = this.piece('rods', cyl.axis);
      cyl.rod = new Group();
      rods.add(cyl.rod);
      const rs = rodShape();
      for (const [y, r] of [[0, 0.041], [ROD, 0.023]]) { const h = new Shape(); h.absarc(0, y, r, 0, Math.PI * 2, true); rs.holes.push(h); }
      this.add('rods', plate(rs, 0.04, 0.007, 28), null, { piece: cyl.rod, edges: 40 });
      for (const x of [-0.052, 0.052]) {
        this.add('rods', new CylinderGeometry(0.011, 0.011, 0.07, 12), (m) => { m.position.set(x, -0.02, 0); }, { piece: cyl.rod, edges: 0 });
      }
      this.moving.push(cyl);
    }

    // intake: one runner from each head into a common air box above the V (simplified)
    const tube = (points, radius) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 48, radius, 18, false);
    this.add('intake', tube([[0.33, 0.69, -0.045], [0.26, 0.82, -0.03], [0.14, 0.92, 0]], 0.055), null, { edges: 0 });
    this.add('intake', tube([[-0.33, 0.69, 0.045], [-0.26, 0.82, 0.03], [-0.14, 0.92, 0]], 0.055), null, { piece: this.parts.get('intake').pieces[0].node, edges: 0 });
    this.add('intake', softBox(0.46, 0.16, 0.42, { round: 0.07, chamfer: 0.03 }), (m) => { m.position.set(0, 0.99, 0); }, { piece: this.parts.get('intake').pieces[0].node, edges: 40 });

    // exhaust: one pipe from the outer side of each head, joined under the engine into a silencer (simplified)
    this.add('exhaust', tube([[0.69, 0.33, -0.045], [0.86, 0.08, -0.1], [0.66, -0.45, -0.3], [0.1, -0.52, -0.4], [-0.2, -0.52, -0.42]], 0.045), null, { edges: 0 });
    const ex = this.parts.get('exhaust').pieces[0].node;
    this.add('exhaust', tube([[-0.69, 0.33, 0.045], [-0.82, 0.1, -0.15], [-0.62, -0.3, -0.4], [-0.3, -0.5, -0.42]], 0.045), null, { piece: ex, edges: 0 });
    this.add('exhaust', lathe([[0, -0.3], [0.085, -0.3], [0.11, -0.26], [0.11, 0.26], [0.085, 0.3], [0.03, 0.3], [0.03, 0.36], [0, 0.36]], 40), (m) => {
      m.rotation.z = Math.PI / 2; m.position.set(-0.42, -0.52, -0.42);
    }, { piece: ex, edges: 30 });

    // intermediate gearbox (ratio 1.86): a housing beside the crankcase with its gear pair on the outer face, a small
    // gear on the crank's axis driving a large one (26 : 14 teeth ≈ 1.86, drawn to that ratio), and the shaft to the
    // DSG from the large gear
    this.add('intermediate', softBox(0.6, 0.4, 0.14, { round: 0.08, chamfer: 0.02 }), (m) => { m.position.set(-0.13, -0.06, 0.31); }, { edges: 40 });
    const im = this.parts.get('intermediate').pieces[0].node;
    this.gears = [];
    for (const [teeth, tip, x] of [[14, 0.074, 0], [26, 0.134, -0.2]]) {
      const g = new Group();
      g.position.set(x, 0, 0.395);
      im.add(g);
      this.add('intermediate', plate(gearShape(teeth, tip, tip - 0.014, 0.024), 0.026, 0.004), null, { piece: g, edges: 0 });
      this.add('intermediate', new CylinderGeometry(0.03, 0.03, 0.05, 20), (m) => { m.rotation.x = Math.PI / 2; }, { piece: g, edges: 0 });
      this.gears.push({ g, ratio: teeth });
    }
    this.add('intermediate', new CylinderGeometry(0.03, 0.03, 0.4, 16), (m) => { m.rotation.z = Math.PI / 2; m.position.set(-0.5, 0, 0.31); }, { piece: im, edges: 0 });
    this.labelAnchor('intermediate', new Vector3(0.0, -0.3, 0.4), 'below');

    // 7-speed DSG behind the engine, the rear axle comes out of it (mid engine, rear-wheel drive); on its input, the
    // two clutches a dual-clutch gearbox has, drawn as two discs
    this.add('dsg', softBox(0.46, 0.42, 0.62, { round: 0.09, chamfer: 0.025 }), (m) => { m.position.set(-0.86, -0.16, 0.08); }, { edges: 40 });
    const dsg = this.parts.get('dsg').pieces[0].node;
    for (const [x, r, w] of [[-0.618, 0.13, 0.018], [-0.598, 0.112, 0.012], [-0.578, 0.13, 0.018]]) {
      this.add('dsg', new CylinderGeometry(r, r, w, 48), (m) => { m.rotation.z = Math.PI / 2; m.position.set(x, -0.02, 0.24); }, { piece: dsg, edges: 30 });
    }
    this.labelAnchor('dsg', new Vector3(-0.86, 0.06, 0.08));

    // rear axle: two drive shafts to the hubs, with the wheels as thin rings (only to show where the drive goes)
    const axle = this.piece('axle');
    this.axle = new Group();
    this.axle.position.set(-0.86, -0.26, 0);
    axle.add(this.axle);
    for (const side of [-1, 1]) {
      this.add('axle', new CylinderGeometry(0.035, 0.035, 0.82, 16), (m) => { m.rotation.x = Math.PI / 2; m.position.z = side * 0.6; }, { piece: this.axle, edges: 0 });
      this.add('axle', new CylinderGeometry(0.15, 0.15, 0.07, 40), (m) => { m.rotation.x = Math.PI / 2; m.position.z = side * 1.03; }, { piece: this.axle });
      this.add('axle', new TorusGeometry(0.34, 0.05, 14, 64), (m) => { m.position.z = side * 1.05; }, { piece: this.axle, edges: 0 });
    }
    this.labelAnchor('axle', new Vector3(-1.24, -0.26, 1.05), 'left');

    // where "forward" is: a small arrow on the floor
    const arrowMat = new MeshStandardMaterial({ color: ACCENT, metalness: 0.2, roughness: 0.6, transparent: true, opacity: 0.75 });
    const arrowGeo = new ConeGeometry(0.06, 0.16, 20);
    const arrow = new Mesh(arrowGeo, arrowMat);
    arrow.rotation.z = -Math.PI / 2;
    arrow.position.set(0.95, -1.08, -0.7);
    arrow.raycast = () => {};
    this.scene.add(arrow);
    this.disposables.push(arrowMat, arrowGeo);
    this.forwardAnchor = new Vector3(0.95, -1.0, -0.7);

    for (const p of this.parts.values()) for (const piece of p.pieces) piece.base.copy(piece.node.position);
    this.pose();
  }

  labelAnchor(id, v, side = 'above') { const p = this.part(id); p.anchor = v; p.labelSide = side; }

  /** Texts of the labels on the stage: { intermediate, dsg, axle, forward, selected? }. */
  setLabels(texts) {
    for (const [id, text] of Object.entries(texts)) {
      let l = this.labels.get(id);
      if (!l) {
        const el = document.createElement('span');
        // "part:<id>" labels name the selected part (shown only while it is selected)
        el.className = id.startsWith('part:') ? 'schem-label is-selected' : `schem-label schem-label-${id}`;
        this.labelLayer.appendChild(el);
        l = { el };
        this.labels.set(id, l);
      }
      l.el.textContent = text;
    }
    this.requestRender();
  }

  /** Pistons, rods, cams and axle for the current crank angle. */
  pose() {
    const t = this.theta;
    this.crank.rotation.z = -t;
    // the crank pin, in the x-y plane, as the crank turns
    const pin = new Vector3(CRANK * Math.sin(t), CRANK * Math.cos(t), 0);
    for (const cyl of this.moving) {
      const a = t - cyl.phase; // the crank angle measured from this cylinder's axis
      const s = pistonDistance(a);
      const pinPos = cyl.axis.clone().multiplyScalar(s);
      cyl.piston.position.set(pinPos.x, pinPos.y, cyl.z);
      cyl.rod.position.set(pin.x, pin.y, cyl.z);
      const d = pinPos.clone().sub(pin);
      cyl.rod.rotation.z = Math.atan2(-d.x, d.y);
      for (const cam of cyl.cams) cam.rotation.z = -t / 2; // camshafts turn at half the crank speed
    }
    // the gear pair of the intermediate gearbox: the small one turns with the crank, the large one the other way
    const [small, large] = this.gears;
    small.g.rotation.z = -t;
    large.g.rotation.z = (t * small.ratio) / large.ratio + Math.PI / large.ratio;
    this.axle.rotation.z = -t / 6;
  }

  // ---- view ---------------------------------------------------------------------------------------------------

  /** The camera: front-right three-quarter view, a little above, framing the engine fully apart. */
  frame() {
    this.userView = false;
    this.placeCamera(smooth(this.explode ?? 0));
  }

  /**
   * Default view for separation `e` (0..1, already eased): the pieces are placed for `e`, then the camera (a fixed
   * front-right three-quarter direction) is pulled back just enough for the whole assembly's bounding box to fit the
   * screen, with a margin for the labels, at any aspect ratio. So it is tight when assembled and wide when apart.
   */
  placeCamera(e) {
    this.apply(e);
    this.root.updateMatrixWorld(true);
    // a sample of the real vertices (a box's corners would leave the parts far too small on screen)
    if (!this.fitPoints) {
      this.fitPoints = [];
      for (const part of this.parts.values()) {
        for (const mesh of part.meshes) {
          const pos = mesh.geometry.attributes.position;
          const step = Math.max(1, Math.floor(pos.count / 120));
          const local = [];
          for (let i = 0; i < pos.count; i += step) local.push(new Vector3().fromBufferAttribute(pos, i));
          this.fitPoints.push({ mesh, local });
        }
      }
    }
    const pts = [];
    for (const { mesh, local } of this.fitPoints) for (const v of local) pts.push(v.clone().applyMatrix4(mesh.matrixWorld));
    // the "forward" arrow on the floor and its label must be in view too
    pts.push(new Vector3(0.95, -1.16, -0.7), new Vector3(0.95, -0.9, -0.7));
    const centre = new Box3().setFromPoints(pts).getCenter(new Vector3());
    const az = MathUtils.degToRad(34);
    const el = MathUtils.degToRad(20);
    const back = new Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)); // toward the camera
    const right = new Vector3(0, 1, 0).cross(back).normalize();
    const up = back.clone().cross(right);
    const tanV = Math.tan(MathUtils.degToRad(this.camera.fov / 2)) * 0.9; // a small margin top and bottom for the labels
    const tanH = Math.tan(MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect * 0.92;
    // pull back until every point fits, then shift the aim so the parts sit in the middle; twice is enough to settle
    const rel = pts.map((p) => { const q = p.sub(centre); return [q.dot(right), q.dot(up), q.dot(back)]; });
    let sr = 0;
    let su = 0;
    let dist = 0;
    for (let pass = 0; pass < 3; pass++) {
      dist = 0;
      for (const [r, u, d] of rel) dist = Math.max(dist, d + Math.abs(r - sr) / tanH, d + Math.abs(u - su) / tanV);
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const [r, u, d] of rel) {
        const k = dist / (dist - d);
        x0 = Math.min(x0, (r - sr) * k); x1 = Math.max(x1, (r - sr) * k);
        y0 = Math.min(y0, (u - su) * k); y1 = Math.max(y1, (u - su) * k);
      }
      sr += (x0 + x1) / 2;
      su += (y0 + y1) / 2;
    }
    centre.addScaledVector(right, sr).addScaledVector(up, su);
    this.controls.target.copy(centre);
    this.camera.position.copy(centre).addScaledVector(back, dist);
    this.controls.update();
    this.requestRender();
  }

  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 40 : 30;
    this.camera.updateProjectionMatrix();
    // the default view is fitted to the screen's shape, so it is fitted again whenever that changes
    if (!this.userView) this.placeCamera(smooth(this.explode));
    this.requestRender();
  }

  /** 0 = assembled, 1 = fully apart. Animated unless reduced motion is asked for. */
  setExplode(v) {
    this.explodeTarget = MathUtils.clamp(v, 0, 1);
    if (this.opts.reducedMotion) {
      this.explode = this.explodeTarget;
      if (!this.userView) { this.placeCamera(smooth(this.explode)); this.controls.update(); }
    }
    this.requestRender();
  }

  /** The slow "running" animation (never under reduced motion). */
  setRunning(on) {
    this.running = Boolean(on) && !this.opts.reducedMotion;
    this.last = undefined;
    this.requestRender();
  }

  select(id) {
    this.selected = id && this.parts.has(id) ? id : null;
    for (const [pid, p] of this.parts) {
      const on = pid === this.selected;
      p.material.emissive.copy(on ? ACCENT : new Color(0));
      p.material.emissiveIntensity = on ? 0.42 : 1;
      p.edgeMaterial.color.copy(on ? ACCENT : EDGE);
      p.edgeMaterial.opacity = on ? 0.9 : 0.26;
    }
    this.requestRender();
  }

  pick(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const p = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(p, this.camera);
    const targets = [];
    for (const part of this.parts.values()) targets.push(...part.meshes);
    const hit = this.ray.intersectObjects(targets, false)[0];
    return hit ? hit.object.userData.part : null;
  }

  /** Places every piece for the eased separation `e`. */
  apply(e = smooth(this.explode)) {
    for (const [id, p] of this.parts) {
      const off = EXPLODE[id];
      for (const piece of p.pieces) {
        const d = typeof off === 'number' && piece.dir ? piece.dir.clone().multiplyScalar(off * (piece.mult ?? 1)) : new Vector3(...(Array.isArray(off) ? off : [0, 0, 0]));
        piece.node.position.copy(piece.base).addScaledVector(d, e);
      }
    }
  }

  /**
   * Labels with leader lines. Each label starts at its preferred side of its anchor (a point of its part, or the
   * top of the selected part), then overlapping labels are pushed apart and every label is kept inside the stage;
   * a thin line joins each label to its anchor. The selected part gets a label in the accent colour too.
   */
  placeLabels() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const v = new Vector3();
    const screen = (world) => { v.copy(world).project(this.camera); return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, behind: v.z > 1 }; };
    const items = [];
    for (const [id, l] of this.labels) {
      let anchor = null;
      let side = 'above';
      let lead = 26;
      if (id === 'forward') {
        anchor = this.forwardAnchor; lead = 0;
      } else if (id.startsWith('part:')) {
        const pid = id.slice(5);
        const p = this.parts.get(pid);
        if (pid === this.selected && !p?.anchor) {
          const b = (this.partBox ??= new Box3()).setFromObject(p.group);
          anchor = new Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
          lead = 34;
        }
      } else {
        const p = this.parts.get(id);
        if (p?.anchor) {
          // the anchor moves with the first piece of its part
          anchor = p.anchor.clone().add(p.pieces[0].node.position).sub(p.pieces[0].base);
          side = p.labelSide;
        }
        l.el.classList.toggle('is-selected', id === this.selected);
      }
      if (!anchor) { l.el.style.visibility = 'hidden'; continue; }
      const a = screen(anchor);
      const lw = l.el.offsetWidth;
      const lh = l.el.offsetHeight;
      let x = a.x - lw / 2;
      let y = a.y - lead - lh;
      if (side === 'below') y = a.y + lead;
      if (side === 'left') { x = a.x - lead - lw; y = a.y - lh / 2; }
      if (id === 'forward') y = a.y - lh;
      items.push({ l, a, x, y, lw, lh, lead, sel: id.startsWith('part:') || id === this.selected });
    }
    const clamp = (it) => {
      it.x = MathUtils.clamp(it.x, 4, Math.max(4, w - it.lw - 4));
      it.y = MathUtils.clamp(it.y, 4, Math.max(4, h - it.lh - 4));
    };
    items.forEach(clamp);
    // push overlapping labels apart, vertically (a few passes are enough for a handful of labels)
    for (let pass = 0; pass < 12; pass++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const A = items[i];
          const B = items[j];
          const ox = Math.min(A.x + A.lw, B.x + B.lw) - Math.max(A.x, B.x) + 6;
          const oy = Math.min(A.y + A.lh, B.y + B.lh) - Math.max(A.y, B.y) + 6;
          if (ox <= 0 || oy <= 0) continue;
          const [top, bottom] = A.y + A.lh / 2 <= B.y + B.lh / 2 ? [A, B] : [B, A];
          top.y -= oy / 2;
          bottom.y += oy / 2;
          clamp(top); clamp(bottom);
          moved = true;
        }
      }
      if (!moved) break;
    }
    const lines = [];
    for (const it of items) {
      it.l.el.style.transform = `translate(${Math.round(it.x)}px, ${Math.round(it.y)}px)`;
      it.l.el.style.visibility = it.a.behind ? 'hidden' : 'visible';
      if (!it.lead || it.a.behind) continue;
      // from the anchor to the nearest point of the label's box
      const ex = MathUtils.clamp(it.a.x, it.x, it.x + it.lw);
      const ey = MathUtils.clamp(it.a.y, it.y, it.y + it.lh);
      if (Math.hypot(ex - it.a.x, ey - it.a.y) < 4) continue;
      const cls = it.sel ? ' class="is-selected"' : '';
      lines.push(`<line${cls} x1="${it.a.x.toFixed(1)}" y1="${it.a.y.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}"/><circle${cls} cx="${it.a.x.toFixed(1)}" cy="${it.a.y.toFixed(1)}" r="2.6"/>`);
    }
    const markup = lines.join('');
    if (markup !== this.leaderMarkup) { this.leaders.innerHTML = markup; this.leaderMarkup = markup; }
  }

  requestRender() {
    if (this.pending || this.disposed || this.lost) return;
    this.pending = true;
    requestAnimationFrame((now) => {
      this.pending = false;
      if (this.disposed || this.lost) return;
      let moving = this.controls.update();
      const e = Math.abs(this.explodeTarget - this.explode) < 0.002 ? this.explodeTarget : this.explode + (this.explodeTarget - this.explode) * 0.12;
      if (e !== this.explode) {
        moving = true;
        if (!this.userView) { this.placeCamera(smooth(e)); this.controls.update(); }
      }
      this.explode = e;
      if (this.running) {
        const dt = this.last === undefined ? 0 : Math.min((now - this.last) / 1000, 0.05);
        this.theta += dt * Math.PI * 0.9; // under half a turn a second: slow enough to follow each piece
        this.last = now;
        this.pose();
        moving = true;
      }
      this.apply();
      this.composer.render();
      this.placeLabels();
      if (moving || this.explode !== this.explodeTarget) this.requestRender();
    });
  }

  dispose() {
    this.disposed = true;
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('pointerdown', this.onDown);
    canvas.removeEventListener('pointerup', this.onUp);
    this.host.removeEventListener('wheel', this.onWheel, { capture: true });
    this.controls.dispose();
    for (const p of this.parts.values()) { p.material.dispose(); p.edgeMaterial.dispose(); }
    for (const d of this.disposables) d.dispose();
    this.envTarget.dispose();
    this.ao.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    canvas.remove();
    this.labelLayer.remove();
  }
}

export { PART_IDS };
