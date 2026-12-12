// Quality tiers of the 3D viewer, and the first guess of which one a device can run.
// The viewer starts at the tier chosen here and only ever steps DOWN while it runs (viewer.js, #adaptQuality):
// a guess that was too optimistic costs a few seconds, one that was too pessimistic would cost the whole visit,
// so the guess is conservative only where the signs are clear.

/**
 * pixelRatio: highest device-pixel ratio drawn (the screen's own ratio if lower)
 * samples: MSAA samples of the HDR target (only with the composer)
 * composer: HDR post-processing (bloom + output pass); without it the scene is drawn straight to the screen
 * bloom: glow around lamps and highlights
 * hdBackdrop: 4096-wide sky photo (otherwise 2048)
 * hdEnvironment: 1024-wide HDR for the reflections (otherwise 512)
 * On top of this, the car and the rooftop read the tier name: 'low' turns off the glass refraction
 * (transmission) and the floor's normal map.
 */
export const QUALITY_TIERS = {
  high: { pixelRatio: 1.5, samples: 4, composer: true, bloom: true, hdBackdrop: true, hdEnvironment: true },
  medium: { pixelRatio: 1.25, samples: 2, composer: true, bloom: true, hdBackdrop: false, hdEnvironment: true },
  low: { pixelRatio: 1, samples: 0, composer: false, bloom: false, hdBackdrop: false, hdEnvironment: false },
};
const ORDER = ['high', 'medium', 'low'];

export function nextLowerTier(tier) {
  return ORDER[ORDER.indexOf(tier) + 1] ?? null;
}

/** ?quality=low|medium|high in the address (before or after the # of the hash router) forces a tier. */
export function forcedQuality(href = window.location.href) {
  const m = /[?&]quality=(low|medium|high)\b/.exec(href);
  return m ? m[1] : null;
}

/** The GPU's name when the browser tells it (Firefox and Safari may hide it or give a generic one). */
export function gpuName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    return '';
  }
}

/** A CPU renderer (no usable GPU). Measured: SwiftShader draws the low tier at about 3 fps at 1400 px wide. */
export function isSoftwareRenderer(gpu = '') {
  return /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(gpu);
}

/**
 * Highest pixel ratio for a tier. A software renderer starts at the floor (0.75) at once: its frames are so slow
 * (often over 200 ms) that the running measurement would read them as pauses and never step down.
 */
export function maxPixelRatio(tier, software = false) {
  return software && tier === 'low' ? 0.75 : QUALITY_TIERS[tier].pixelRatio;
}

/**
 * Pure decision from what is known about the device (exported for the tests).
 * @param {object} d { gpu, mobile, memory, cores, halfFloat }
 */
export function chooseQuality({ gpu = '', mobile = false, memory, cores, halfFloat = true }) {
  if (isSoftwareRenderer(gpu)) return 'low';
  if (!halfFloat) return 'low'; // no HDR render target: the composer cannot run
  if ((memory && memory <= 2) || (mobile && memory && memory <= 3)) return 'low';
  if (mobile) return 'medium';
  if (/intel|iris|uhd graphics|hd graphics|mali|adreno|powervr|apple gpu|videocore/i.test(gpu)) return 'medium';
  if ((memory && memory <= 4) || (cores && cores <= 4)) return 'medium';
  return 'high';
}

export function detectQuality(renderer) {
  const forced = forcedQuality();
  if (forced) return forced;
  const gl = renderer.getContext();
  const minSide = Math.min(window.screen?.width ?? 1920, window.screen?.height ?? 1080);
  return chooseQuality({
    gpu: gpuName(gl),
    mobile: Boolean(window.matchMedia?.('(pointer: coarse)').matches) && minSide < 820,
    memory: navigator.deviceMemory,
    cores: navigator.hardwareConcurrency,
    halfFloat: renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'),
  });
}
