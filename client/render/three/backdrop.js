// The far background of the night scene: the sky and the skyline of "Rooftop Night" by Poly Haven (CC0).
// Files made by scripts/prepare-assets.mjs from the original 4k/2k HDRIs:
//   - rooftop_night_1k.hdr (rooftop_night_512.hdr on the low quality tier): real HDR light for the
//     reflections and the image-based lighting (PMREM);
//   - rooftop_night_bg.jpg (4096 wide) / rooftop_night_bg_2k.jpg (2048 wide): what the visitor sees. Only the
//     top of the panorama is kept, from the zenith down to 8.4 degrees below the horizon. A JPEG cannot hold
//     values above white, so it stores y = kx / (1 + kx) and the shader turns it back into x = y / (k (1 - y)):
//     the street lights stay brighter than white and still glow through the tone mapping and the bloom.
// The photo is drawn as a sky at infinity (it moves with the camera, so it has no size and no floor): the
// ground the car stands on, the parapet and the lamp posts are real geometry (rooftop.js). Nothing of the
// photo is ever laid on the floor, so the buildings in it keep their shape from every angle.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export const NIGHT_ENV_URL = './assets3d/rooftop_night_1k.hdr';
export const NIGHT_ENV_URL_LOW = './assets3d/rooftop_night_512.hdr';
export const NIGHT_BG_URL = './assets3d/rooftop_night_bg.jpg';
export const NIGHT_BG_URL_2K = './assets3d/rooftop_night_bg_2k.jpg';
/** Must match BG_KEY in scripts/prepare-assets.mjs. */
const BG_KEY = 2;
/** Equirectangular v (0 = straight down, 1 = straight up) of the bottom row kept in the JPEG: 1 - 1120 / 2048. */
const BG_V_MIN = 1 - 1120 / 2048;

export const SKY = {
  // turns the panorama so the city lights (the middle of the photo) sit behind the car in the default
  // three-quarter view; the environment (reflections) gets the same angle, so what the paint reflects
  // matches what is behind it
  rotation: 2.45,
  // below this elevation (radians) the photo shows its own rooftop floor: there the sky fades to the dark,
  // blurred glow of a city far below, which only shows over the parapet from high camera angles
  horizon: -0.022,
};

export function loadNightEnvironment(renderer, { low = false } = {}) {
  return new RGBELoader().loadAsync(low ? NIGHT_ENV_URL_LOW : NIGHT_ENV_URL).then((hdr) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(hdr).texture;
    pmrem.dispose();
    hdr.dispose();
    return env;
  });
}

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    // just in front of the far plane (exactly on it, rounding clips some pixels away): behind everything else
    gl_Position.z = gl_Position.w * 0.99999;
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  uniform sampler2D map;
  uniform mat3 rot;
  uniform float vMin;
  uniform float horizon;
  varying vec3 vDir;

  vec3 decode( vec3 y ) {
    y = min( y, vec3( 0.996 ) );
    vec3 x = y / ( ${BG_KEY.toFixed(1)} * ( 1.0 - y ) );
    // soft knee above 1.0 (max 2.0): city lamps still glow a little through the bloom, without a halo
    vec3 over = max( x - 1.0, vec3( 0.0 ) );
    return min( x, vec3( 1.0 ) ) + over / ( 1.0 + over );
  }

  void main() {
    vec3 d = normalize( rot * vDir );
    float e = asin( clamp( d.y, -1.0, 1.0 ) );
    float u = atan( d.z, d.x ) * RECIPROCAL_PI2 + 0.5;
    float v = ( max( e, horizon ) * RECIPROCAL_PI + 0.5 - vMin ) / ( 1.0 - vMin );
    // u jumps from 1 to 0 at the back of the sphere: there the screen-space derivatives would be huge and
    // the GPU would pick the blurriest mipmap (a visible seam). Take the derivatives of a copy shifted by
    // half a turn and keep whichever is smaller.
    vec2 uv = vec2( u, v );
    vec2 uv2 = vec2( fract( u + 0.5 ), v );
    vec2 dx = dFdx( uv ), dy = dFdy( uv );
    vec2 dx2 = dFdx( uv2 ), dy2 = dFdy( uv2 );
    if ( abs( dx2.x ) + abs( dy2.x ) < abs( dx.x ) + abs( dy.x ) ) { dx.x = dx2.x; dy.x = dy2.x; }
    vec3 col = decode( textureGrad( map, uv, dx, dy ).rgb );
    float below = horizon - e;
    if ( below > 0.0 ) {
      // under the skyline: the photo's horizon row, heavily blurred and dimmed, fading to the dark ground
      vec3 far = decode( textureLod( map, vec2( u, v ), 5.0 ).rgb ) * 0.4;
      col = mix( col, far, smoothstep( 0.0, 0.015, below ) );
      col = mix( col, vec3( 0.006, 0.007, 0.010 ), smoothstep( 0.0, 0.14, below ) );
    }
    gl_FragColor = vec4( col, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Loads the backdrop. `hd` picks the 4096-wide photo (high tier), otherwise the 2048-wide one.
 * Returns { mesh, setHd(hd) → Promise, dispose() }.
 */
export function loadNightBackdrop(renderer, { hd = true } = {}) {
  const loader = new THREE.TextureLoader();
  const load = (big) => loader.loadAsync(big ? NIGHT_BG_URL : NIGHT_BG_URL_2K).then((tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    return tex;
  });
  return load(hd).then((tex) => {
    const material = new THREE.ShaderMaterial({
      name: 'NightSky',
      uniforms: {
        map: { value: tex },
        rot: { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(-SKY.rotation)) },
        vMin: { value: BG_V_MIN },
        horizon: { value: SKY.horizon },
      },
      vertexShader,
      fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material);
    mesh.name = 'night-sky';
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    // centred on the camera every frame: a sky at infinity, it never gets closer or further
    mesh.onBeforeRender = (_r, _s, camera) => { mesh.position.copy(camera.position); mesh.updateMatrixWorld(); };
    let current = tex;
    let isHd = hd;
    return {
      mesh,
      /** Swaps to the other resolution (used when the quality drops at run time). */
      setHd(next) {
        if (next === isHd) return Promise.resolve();
        isHd = next;
        return load(next).then((t) => {
          if (isHd !== next || !material.uniforms) { t.dispose(); return; }
          const old = current;
          current = t;
          material.uniforms.map.value = t;
          old.dispose();
        });
      },
      dispose() {
        mesh.geometry.dispose();
        material.dispose();
        current.dispose();
      },
    };
  });
}
