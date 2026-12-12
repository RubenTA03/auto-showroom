// The rooftop the car stands on in the exterior view: real geometry, not a photo on the floor.
// - Floor: a 40 x 40 m concrete slab. Its colour, roughness and normal maps are generated here (tileable
//   noise, 512 px, nothing downloaded); a shader on top adds what must not repeat every 3 m: large tone
//   changes, stains, the expansion joints of the slab, the painted parking bays (a little worn), damp patches
//   that are smoother and darker (they mirror the sky and the lamps), and the pools of light under the lamps.
// - Parapet: a low concrete wall with a galvanised railing all round, which hides the photo's own floor and
//   leaves only the sky and the city above it (the backdrop, backdrop.js, is a sky at infinity).
// - Three lamp posts with a glowing head (it blooms) and their pool of light painted into the floor shader,
//   so they cost no real light.
// The car sits in a bay at the origin, nose towards +x (the aisle).
import * as THREE from 'three';

export const ROOF = { half: 20, wall: 0.95, rail: 1.3 };
/** Lamp posts: x, z (metres) and the strength of their pool on the floor. The arm points at the middle. */
const LAMPS = [
  { x: -11.5, z: -5, pool: 1 },
  { x: -3, z: -15.5, pool: 1 },
  { x: 9.5, z: 14, pool: 0.85 },
].map((l) => ({ ...l, angle: Math.atan2(l.z, -l.x) }));
const LAMP_HEIGHT = 6;
const LAMP_COLOR = new THREE.Color(1.0, 0.92, 0.8);

// ------------------------------------------------------------------ procedural textures (tileable)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise on a `cells` x `cells` lattice that wraps around, sampled on a size x size grid. */
function tileNoise(size, cells, random) {
  const lattice = new Float32Array(cells * cells);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = random();
  const out = new Float32Array(size * size);
  const step = cells / size;
  for (let y = 0; y < size; y += 1) {
    const fy = y * step;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const wy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells;
    const r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < size; x += 1) {
      const fx = x * step;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const wx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cells;
      const c1 = (x0 + 1) % cells;
      const a = lattice[r0 + c0] + (lattice[r0 + c1] - lattice[r0 + c0]) * wx;
      const b = lattice[r1 + c0] + (lattice[r1 + c1] - lattice[r1 + c0]) * wx;
      out[y * size + x] = a + (b - a) * wy;
    }
  }
  return out;
}

function fbm(size, octaves, random) {
  const out = new Float32Array(size * size);
  let total = 0;
  for (const [cells, amp] of octaves) {
    const n = tileNoise(size, cells, random);
    for (let i = 0; i < out.length; i += 1) out[i] += n[i] * amp;
    total += amp;
  }
  for (let i = 0; i < out.length; i += 1) out[i] /= total;
  return out;
}

function dataTexture(data, size, srgb) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Colour, roughness (green channel) and normal maps of brushed concrete, one 3 x 3 m tile. */
function concreteTextures(size = 512) {
  const random = rng(7);
  const tone = fbm(size, [[4, 1], [8, 0.6], [16, 0.35]], random);
  const grain = fbm(size, [[64, 0.5], [128, 0.7], [256, 1]], random);
  const bumps = fbm(size, [[32, 0.6], [96, 0.8], [256, 0.5]], random);
  const n = size * size;
  const color = new Uint8Array(n * 4);
  const rough = new Uint8Array(n * 4);
  const normal = new Uint8Array(n * 4);
  for (let i = 0; i < n; i += 1) {
    // small dark pits (air bubbles in the concrete) and a few light aggregate grains
    const r = random();
    const pit = r < 0.004 ? 0.55 : r > 0.996 ? 1.18 : 1;
    const k = (0.86 + 0.22 * (tone[i] - 0.5) + 0.22 * (grain[i] - 0.5)) * pit;
    color[i * 4] = Math.min(255, 140 * k);
    color[i * 4 + 1] = Math.min(255, 137 * k);
    color[i * 4 + 2] = Math.min(255, 131 * k);
    color[i * 4 + 3] = 255;
    rough[i * 4 + 1] = Math.min(255, 255 * (0.82 + 0.22 * (grain[i] - 0.5) - 0.06 * (tone[i] - 0.5)));
    rough[i * 4 + 3] = 255;
  }
  const h = (x, y) => bumps[((y + size) % size) * size + ((x + size) % size)] * 0.7 + grain[((y + size) % size) * size + ((x + size) % size)] * 0.3;
  const strength = 2.2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      normal[i] = 127.5 + (-dx / len) * 127.5;
      normal[i + 1] = 127.5 + (dy / len) * 127.5;
      normal[i + 2] = 127.5 + (1 / len) * 127.5;
      normal[i + 3] = 255;
    }
  }
  return {
    map: dataTexture(color, size, true),
    roughnessMap: dataTexture(rough, size, false),
    normalMap: dataTexture(normal, size, false),
  };
}

// ------------------------------------------------------------------ shader additions
const NOISE_GLSL = /* glsl */ `
  varying vec3 vRoof;
  uniform vec4 roofLamps[ ${LAMPS.length} ];
  uniform vec3 roofLampColor;
  float roofHash( vec2 p ) {
    p = fract( p * vec2( 123.34, 456.21 ) );
    p += dot( p, p + 45.32 );
    return fract( p.x * p.y );
  }
  float roofNoise( vec2 p ) {
    vec2 i = floor( p );
    vec2 f = fract( p );
    vec2 w = f * f * ( 3.0 - 2.0 * f );
    float a = roofHash( i );
    float b = roofHash( i + vec2( 1.0, 0.0 ) );
    float c = roofHash( i + vec2( 0.0, 1.0 ) );
    float d = roofHash( i + vec2( 1.0, 1.0 ) );
    return mix( mix( a, b, w.x ), mix( c, d, w.x ), w.y );
  }
  // a line of half-width w at distance dist, antialiased; thinner than a pixel it fades instead of flickering
  float roofLine( float dist, float w, float fw ) {
    return ( 1.0 - smoothstep( w - fw, w + fw, dist ) ) * clamp( w / max( fw, 1e-4 ), 0.0, 1.0 );
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  #include <map_fragment>
  vec2 wp = vRoof.xz;
  vec2 fw = fwidth( wp );
  float fwm = max( fw.x, fw.y );
  // large, slow changes of tone and a few stains: the 3 m texture never reads as a repeat
  float macro = roofNoise( wp * 0.09 ) * 0.6 + roofNoise( wp * 0.31 + 4.7 ) * 0.4;
  diffuseColor.rgb *= 0.78 + 0.36 * macro;
  float stain = smoothstep( 0.58, 0.82, roofNoise( wp * 0.17 + 7.3 ) * 0.75 + roofNoise( wp * 0.9 ) * 0.25 );
  diffuseColor.rgb *= 1.0 - 0.28 * stain;
  // expansion joints of the slab, every 6 m (none under the car)
  vec2 jd = abs( fract( ( wp - 3.0 ) / 6.0 + 0.5 ) - 0.5 ) * 6.0;
  float joint = max( roofLine( jd.x, 0.011, fw.x ), roofLine( jd.y, 0.011, fw.y ) );
  diffuseColor.rgb *= 1.0 - 0.5 * joint;
  // painted parking bays: two back-to-back rows (x from -7.8 to 2.6), the aisle, one more row (x 9 to 14.2)
  float rowA = step( -7.8, wp.x ) * step( wp.x, 2.6 );
  float rowB = step( 9.0, wp.x ) * step( wp.x, 14.2 );
  float inside = step( abs( wp.y ), 13.6 );
  float dz = abs( fract( ( wp.y - 1.35 ) / 2.7 + 0.5 ) - 0.5 ) * 2.7;
  float paint = roofLine( dz, 0.055, fw.y ) * ( rowA + rowB ) * inside;
  float backs = max( roofLine( abs( wp.x + 2.6 ), 0.055, fw.x ), roofLine( abs( wp.x - 14.2 ), 0.055, fw.x ) );
  paint = max( paint, backs * step( abs( wp.y ), 13.65 ) );
  // worn paint: patchy at a few centimetres, more worn where tyres run (the ends near the aisle)
  float wearN = mix( roofNoise( wp * 3.3 ), 0.5, smoothstep( 0.02, 0.12, fwm ) );
  float wear = smoothstep( 0.18, 0.62, wearN * 0.75 + roofNoise( wp * 0.7 + 2.0 ) * 0.25 );
  float roofPaint = paint * mix( 0.45, 1.0, wear );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.52, 0.51, 0.47 ), roofPaint );
  // damp patches: darker, and smooth enough to mirror the sky and the lamps (see the roughness below)
  float roofWet = smoothstep( 0.68, 0.84, roofNoise( wp * 0.21 + 3.1 ) * 0.8 + roofNoise( wp * 1.3 + 9.0 ) * 0.2 );
  diffuseColor.rgb *= 1.0 - 0.3 * roofWet;
`;

const WALL_FRAGMENT = /* glsl */ `
  // the wall has no useful uv: sample the concrete texture with world coordinates (along the wall, height)
  vec2 wallUv = vec2( vRoof.x + vRoof.z, vRoof.y ) / 3.0;
  diffuseColor *= texture2D( map, wallUv );
  float macroW = roofNoise( vec2( vRoof.x + vRoof.z, vRoof.y * 3.0 ) * 0.25 );
  // darker towards the foot (rain splashes) and a few streaks running down
  float streak = roofNoise( vec2( ( vRoof.x + vRoof.z ) * 2.3, 0.0 ) );
  diffuseColor.rgb *= ( 0.72 + 0.3 * macroW ) * mix( 0.72, 1.0, smoothstep( 0.0, 0.35, vRoof.y ) ) * ( 1.0 - 0.18 * smoothstep( 0.55, 0.9, streak ) );
  float roofPaint = 0.0;
  float roofWet = 0.0;
`;

const LAMP_POOL = /* glsl */ `
  #include <emissivemap_fragment>
  // the lamps' light on the ground: inverse square and cosine falloff from a source 6 m up
  for ( int i = 0; i < ${LAMPS.length}; i ++ ) {
    vec2 dl = vRoof.xz - roofLamps[ i ].xy;
    float h = ${LAMP_HEIGHT.toFixed(1)} - vRoof.y;
    float k = h * h / ( dot( dl, dl ) + h * h );
    totalEmissiveRadiance += diffuseColor.rgb * roofLampColor * roofLamps[ i ].z * k * sqrt( k ) * roofLamps[ i ].w;
  }
`;

function patchConcrete(material, uniforms, wall) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vRoof;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n  vRoof = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
    )}`;
    shader.fragmentShader = `${NOISE_GLSL}\n${shader.fragmentShader
      .replace('#include <map_fragment>', wall ? WALL_FRAGMENT : FLOOR_FRAGMENT)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix( roughnessFactor, 0.34, roofWet );
        roughnessFactor = mix( roughnessFactor, 0.55, roofPaint );`,
      )
      .replace('#include <emissivemap_fragment>', LAMP_POOL)}`;
  };
  material.customProgramCacheKey = () => (wall ? 'roof-wall' : 'roof-floor');
}

// ------------------------------------------------------------------ the rooftop
export function createRooftop(scene, renderer) {
  const group = new THREE.Group();
  group.name = 'rooftop';
  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const tex = concreteTextures(512);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const repeat = (ROOF.half * 2) / 3; // one tile = 3 m
  for (const t of Object.values(tex)) { t.anisotropy = aniso; t.repeat.set(repeat, repeat); track(t); }

  const uniforms = {
    roofLamps: { value: LAMPS.map((l) => new THREE.Vector4(l.x, l.z, l.pool, 0.55)) },
    roofLampColor: { value: LAMP_COLOR },
  };

  // ---------- floor
  const floorMat = track(new THREE.MeshStandardMaterial({
    color: '#ffffff', map: tex.map, roughnessMap: tex.roughnessMap, normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1, metalness: 0, envMapIntensity: 0.75,
    // pushed back a little in the depth buffer: the car's contact shadow and headlight beams lie a few
    // millimetres above it, closer than the depth precision at a grazing angle (they would flicker or vanish)
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8,
  }));
  patchConcrete(floorMat, uniforms, false);
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(ROOF.half * 2, ROOF.half * 2)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.name = 'rooftop-floor';
  group.add(floor);

  // ---------- parapet: concrete wall, a coping on top, and a galvanised railing
  const wallMat = track(new THREE.MeshStandardMaterial({ color: '#d8d4cc', map: tex.map, roughness: 0.92, metalness: 0, envMapIntensity: 0.7 }));
  patchConcrete(wallMat, uniforms, true);
  const copingMat = track(new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: 0.85, metalness: 0, envMapIntensity: 0.7 }));
  const steel = track(new THREE.MeshStandardMaterial({ color: '#9aa0a6', roughness: 0.42, metalness: 0.85, envMapIntensity: 1 }));
  const span = ROOF.half * 2 + 0.3;
  const wallGeo = track(new THREE.BoxGeometry(span, ROOF.wall, 0.3));
  const copingGeo = track(new THREE.BoxGeometry(span + 0.1, 0.06, 0.4));
  const railGeo = track(new THREE.BoxGeometry(span, 0.05, 0.05));
  for (let side = 0; side < 4; side += 1) {
    const angle = (side * Math.PI) / 2;
    const s = new THREE.Group();
    s.rotation.y = angle;
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, ROOF.wall / 2, ROOF.half);
    const coping = new THREE.Mesh(copingGeo, copingMat);
    coping.position.set(0, ROOF.wall + 0.03, ROOF.half);
    const top = new THREE.Mesh(railGeo, steel);
    top.position.set(0, ROOF.rail, ROOF.half - 0.05);
    const mid = new THREE.Mesh(railGeo, steel);
    mid.position.set(0, (ROOF.wall + ROOF.rail) / 2 + 0.02, ROOF.half - 0.05);
    s.add(wall, coping, top, mid);
    group.add(s);
  }
  const postGeo = track(new THREE.BoxGeometry(0.05, ROOF.rail - ROOF.wall, 0.05));
  const perSide = 16;
  const posts = new THREE.InstancedMesh(postGeo, steel, perSide * 4);
  const m = new THREE.Matrix4();
  let n = 0;
  for (let side = 0; side < 4; side += 1) {
    const rot = new THREE.Matrix4().makeRotationY((side * Math.PI) / 2);
    for (let i = 0; i < perSide; i += 1) {
      const x = -ROOF.half + (i + 0.5) * ((ROOF.half * 2) / perSide);
      m.makeTranslation(x, (ROOF.wall + ROOF.rail) / 2 + 0.03, ROOF.half - 0.05).premultiply(rot);
      posts.setMatrixAt(n, m);
      n += 1;
    }
  }
  group.add(posts);

  // ---------- lamp posts
  const poleMat = track(new THREE.MeshStandardMaterial({ color: '#5b6066', roughness: 0.5, metalness: 0.7, envMapIntensity: 0.8 }));
  const glowMat = track(new THREE.MeshBasicMaterial({ color: LAMP_COLOR.clone().multiplyScalar(4.5) }));
  const plinthGeo = track(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 16));
  const poleGeo = track(new THREE.CylinderGeometry(0.055, 0.08, LAMP_HEIGHT, 12));
  const armGeo = track(new THREE.BoxGeometry(1.1, 0.07, 0.07));
  const headGeo = track(new THREE.BoxGeometry(0.62, 0.1, 0.26));
  const glowGeo = track(new THREE.PlaneGeometry(0.52, 0.18));
  for (const l of LAMPS) {
    const lamp = new THREE.Group();
    lamp.position.set(l.x, 0, l.z);
    lamp.rotation.y = l.angle;
    const plinth = new THREE.Mesh(plinthGeo, copingMat);
    plinth.position.y = 0.25;
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = LAMP_HEIGHT / 2;
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0.5, LAMP_HEIGHT - 0.05, 0);
    const head = new THREE.Mesh(headGeo, poleMat);
    head.position.set(1.05, LAMP_HEIGHT - 0.06, 0);
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = Math.PI / 2; // facing down
    glow.position.set(1.05, LAMP_HEIGHT - 0.115, 0);
    lamp.add(plinth, pole, arm, head, glow);
    group.add(lamp);
    // the pool of light sits under the head, not under the pole
    const i = LAMPS.indexOf(l);
    uniforms.roofLamps.value[i].set(l.x + Math.cos(l.angle) * 1.05, l.z - Math.sin(l.angle) * 1.05, l.pool, 0.55);
  }

  scene.add(group);
  return {
    group,
    setVisible(v) { group.visible = v; },
    /** 'low' drops the floor's normal map (one texture fetch and the tangent maths less per pixel). */
    setQuality(level) {
      const want = level === 'low' ? null : tex.normalMap;
      if (floorMat.normalMap !== want) { floorMat.normalMap = want; floorMat.needsUpdate = true; }
    },
    dispose() {
      scene.remove(group);
      posts.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
