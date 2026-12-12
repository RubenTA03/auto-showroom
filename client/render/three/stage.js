// What surrounds the car: the workshop set (floor, turntable, ring) for the mechanics view, the contact
// shadows and light beams that go with every car, and the lights (one tuning per look).
import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Radial gradient on a canvas, used as a soft ambient shadow or a light pool. */
function radialTexture(stops) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStage(scene, renderer) {
  const group = new THREE.Group();
  group.name = 'stage';
  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const floor = new THREE.Mesh(
    track(new THREE.CircleGeometry(40, 64)),
    track(new THREE.MeshStandardMaterial({ color: '#0d0f13', roughness: 0.6, metalness: 0.15, envMapIntensity: 0.12 })),
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const turntable = new THREE.Mesh(
    track(new THREE.CylinderGeometry(3.6, 3.65, 0.03, 96)),
    track(new THREE.MeshPhysicalMaterial({ color: '#16191f', roughness: 0.32, metalness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.18 })),
  );
  turntable.position.y = -0.012;
  // The floor and turntable get the environment as their own envMap so envMapIntensity applies (with only
  // scene.environment, three.js uses scene.environmentIntensity for every material and the studio's softboxes
  // turned the dark floor almost white at grazing angles).
  const reflective = [floor.material, turntable.material];
  group.add(turntable);
  const ring = new THREE.Mesh(
    track(new THREE.TorusGeometry(3.62, 0.008, 6, 160)),
    track(new THREE.MeshBasicMaterial({ color: '#4c8dff', transparent: true, opacity: 0.55 })),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.004;
  group.add(ring);

  const pool = new THREE.Mesh(
    track(new THREE.PlaneGeometry(9, 9)),
    track(new THREE.MeshBasicMaterial({
      map: track(radialTexture([[0, 'rgba(120,150,200,0.16)'], [0.6, 'rgba(60,80,120,0.05)'], [1, 'rgba(0,0,0,0)']])),
      transparent: true, depthWrite: false,
    })),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.006;
  group.add(pool);

  // a wide, faint ambient shadow under the whole car (the sharp contact shadow is baked per car below)
  const ambientTex = track(radialTexture([[0, 'rgba(0,0,0,0.78)'], [0.5, 'rgba(0,0,0,0.5)'], [0.8, 'rgba(0,0,0,0.12)'], [1, 'rgba(0,0,0,0)']]));
  const ambientMat = track(new THREE.MeshBasicMaterial({ map: ambientTex, transparent: true, depthWrite: false }));
  const unitPlane = track(new THREE.PlaneGeometry(1, 1));

  const beamTex = track(radialTexture([[0, 'rgba(255,244,220,0.55)'], [0.5, 'rgba(255,240,210,0.16)'], [1, 'rgba(0,0,0,0)']]));
  const beamMat = track(new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

  // ---------- contact shadow tools (the technique of the three.js "contact shadows" example) ----------
  // An orthographic camera looks UP at the car from the floor and draws its depth: the closer a surface is to
  // the floor, the darker. Blurred twice, that becomes a soft shadow that is dark where the tyres touch.
  const depthMat = track(new THREE.MeshDepthMaterial());
  depthMat.userData.darkness = { value: 1.9 };
  depthMat.onBeforeCompile = (shader) => {
    shader.uniforms.darkness = depthMat.userData.darkness;
    shader.fragmentShader = `uniform float darkness;\n${shader.fragmentShader.replace(
      'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
      'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );',
    )}`;
  };
  depthMat.depthTest = false;
  depthMat.depthWrite = false;
  depthMat.side = THREE.DoubleSide;
  const hBlur = track(new THREE.ShaderMaterial(HorizontalBlurShader));
  const vBlur = track(new THREE.ShaderMaterial(VerticalBlurShader));
  hBlur.depthTest = false;
  vBlur.depthTest = false;
  const quad = new FullScreenQuad();
  disposables.push(quad);

  /** Bakes the contact shadow of `object` once; returns { texture, dispose }. */
  function bakeShadow(object, w, d, height) {
    const size = 512;
    const rt = new THREE.WebGLRenderTarget(size, Math.round((size * d) / w));
    const rtBlur = new THREE.WebGLRenderTarget(rt.width, rt.height);
    rt.texture.generateMipmaps = false;
    rtBlur.texture.generateMipmaps = false;
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, height);
    cam.rotation.x = Math.PI / 2; // look up; image right = +x, image up = +z
    cam.position.y = -0.005;
    const tmp = new THREE.Scene();
    const parent = object.parent;
    tmp.add(object);
    tmp.overrideMaterial = depthMat;
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(tmp, cam);
    tmp.remove(object);
    if (parent) parent.add(object);
    const blur = (amount) => {
      quad.material = hBlur;
      hBlur.uniforms.tDiffuse.value = rt.texture;
      hBlur.uniforms.h.value = amount / rt.width;
      renderer.setRenderTarget(rtBlur);
      quad.render(renderer);
      quad.material = vBlur;
      vBlur.uniforms.tDiffuse.value = rtBlur.texture;
      vBlur.uniforms.v.value = amount / rt.height;
      renderer.setRenderTarget(rt);
      quad.render(renderer);
    };
    blur(2.2);
    blur(1.1); // a second, finer pass removes the blocky look
    renderer.setRenderTarget(prevTarget);
    renderer.setClearAlpha(prevClear);
    rtBlur.dispose();
    return { texture: rt.texture, dispose: () => rt.dispose() };
  }

  scene.add(group);

  // Lights: the reflections come from the HDRI environment; these add shape and a rim.
  const hemi = new THREE.HemisphereLight('#dfe8ff', '#1a1d22', 0.25);
  const key = new THREE.DirectionalLight('#ffffff', 1.2);
  key.position.set(4, 8, 5);
  const rim = new THREE.DirectionalLight('#9fc2ff', 0.8);
  rim.position.set(-6, 3, -5);
  const fill = new THREE.DirectionalLight('#ffffff', 0.25);
  fill.position.set(-3, 2, 6);
  scene.add(hemi, key, rim, fill);
  // Night rooftop: the HDRI does almost all the lighting; the direct lights only add a little shape. The key
  // comes from high up on the side of the floodlights, cool and weak like sodium-free LED street lighting.
  const LIGHTS = {
    studio: { hemi: 0.25, key: 1.2, rim: 0.8, fill: 0.25, keyColor: '#ffffff', keyPos: [4, 8, 5] },
    night: { hemi: 0.06, key: 0.45, rim: 0.22, fill: 0.05, keyColor: '#eef2ff', keyPos: [-3, 9, -4] },
  };

  /**
   * Shadows and light beams sized for one car (call it BEFORE the car is added to the scene).
   * Returns { group, beams, dispose }: the group moves with the car.
   */
  function carExtras(car) {
    const g = new THREE.Group();
    const { length, width, height } = car.size;
    const ambient = new THREE.Mesh(unitPlane, ambientMat);
    ambient.rotation.x = -Math.PI / 2;
    ambient.scale.set(length * 1.15, width * 1.25, 1);
    ambient.position.y = 0.007;
    g.add(ambient);

    let baked = null;
    let shadowMat = null;
    if (renderer) {
      const w = length * 1.25;
      const d = width * 1.5;
      const wasVisible = car.mechanicsGroup.visible;
      car.mechanicsGroup.visible = false;
      baked = bakeShadow(car.root, w, d, Math.max(0.6, height * 0.75));
      car.mechanicsGroup.visible = wasVisible;
      shadowMat = new THREE.MeshBasicMaterial({ map: baked.texture, transparent: true, depthWrite: false, opacity: 1 });
      const contact = new THREE.Mesh(unitPlane, shadowMat);
      contact.rotation.x = -Math.PI / 2;
      contact.scale.set(w, -d, 1); // plane +y (after the rotation: -z) must match the camera's image up (+z)
      contact.position.y = 0.009;
      contact.renderOrder = 1;
      g.add(contact);
    }

    const beams = new THREE.Group();
    for (const s of [1, -1]) {
      const beam = new THREE.Mesh(unitPlane, beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.scale.set(4.2, 2.0, 1);
      beam.position.set(length / 2 + 2.1, 0.01, s * 0.55);
      beams.add(beam);
    }
    beams.visible = false;
    g.add(beams);
    return {
      group: g,
      beams,
      /** The baked shadow matches the assembled car: it fades out while the parts move apart (k = 0..1). */
      setShadowFade(k) {
        if (!shadowMat) return;
        shadowMat.opacity = 1 - THREE.MathUtils.clamp(k * 1.6, 0, 1);
        shadowMat.visible = shadowMat.opacity > 0.001;
      },
      dispose() { baked?.dispose(); shadowMat?.dispose(); },
    };
  }

  return {
    group,
    carExtras,
    /** true: workshop set and studio lights (mechanics view); false: night rooftop, the set is hidden. */
    setStudio(studio) {
      const l = studio ? LIGHTS.studio : LIGHTS.night;
      group.visible = studio;
      hemi.intensity = l.hemi;
      key.intensity = l.key;
      key.color.set(l.keyColor);
      key.position.set(...l.keyPos);
      rim.intensity = l.rim;
      fill.intensity = l.fill;
    },
    setEnvironment(texture, rotation) {
      for (const m of reflective) { m.envMap = texture; m.envMapRotation.copy(rotation); m.needsUpdate = true; }
    },
    dispose() {
      scene.remove(group, hemi, key, rim, fill);
      for (const d of disposables) d.dispose();
    },
  };
}
