// The 3D viewer's first guess of the quality tier (client/render/three/quality.js) and its order of steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseQuality, forcedQuality, isSoftwareRenderer, maxPixelRatio, nextLowerTier, QUALITY_TIERS } from '../client/render/three/quality.js';

test('a dedicated desktop GPU starts on high', () => {
  assert.equal(chooseQuality({ gpu: 'ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', memory: 8, cores: 16 }), 'high');
});

test('software renderers start on low', () => {
  assert.equal(chooseQuality({ gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' }), 'low');
  assert.equal(chooseQuality({ gpu: 'llvmpipe (LLVM 15.0.7, 256 bits)' }), 'low');
});

test('a software renderer on low starts at 0.75x pixels; a real GPU keeps the tier ratio', () => {
  assert.equal(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'), true);
  assert.equal(isSoftwareRenderer('ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)'), false);
  assert.equal(maxPixelRatio('low', true), 0.75);
  assert.equal(maxPixelRatio('low', false), QUALITY_TIERS.low.pixelRatio);
  assert.equal(maxPixelRatio('high', true), QUALITY_TIERS.high.pixelRatio); // forced ?quality=high is respected
});

test('integrated GPUs, phones and small machines start on medium', () => {
  assert.equal(chooseQuality({ gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', memory: 8, cores: 8 }), 'medium');
  assert.equal(chooseQuality({ gpu: 'Apple GPU' }), 'medium');
  assert.equal(chooseQuality({ gpu: 'Adreno (TM) 730', mobile: true, memory: 8 }), 'medium');
  assert.equal(chooseQuality({ gpu: '', memory: 4, cores: 8 }), 'medium');
  assert.equal(chooseQuality({ gpu: '', cores: 4 }), 'medium');
});

test('very little memory or no half-float targets start on low', () => {
  assert.equal(chooseQuality({ gpu: 'Mali-G52', mobile: true, memory: 3 }), 'low');
  assert.equal(chooseQuality({ gpu: '', memory: 2, cores: 8 }), 'low');
  assert.equal(chooseQuality({ gpu: 'NVIDIA GeForce RTX 3060', halfFloat: false }), 'low');
});

test('an unknown GPU name (hidden by the browser) does not by itself lower the tier', () => {
  assert.equal(chooseQuality({ gpu: 'WebKit WebGL', memory: 8, cores: 8 }), 'high');
});

test('?quality= forces a tier, before or after the hash', () => {
  assert.equal(forcedQuality('https://x.test/auto-showroom/?quality=low'), 'low');
  assert.equal(forcedQuality('https://x.test/auto-showroom/#/?color=red&quality=medium'), 'medium');
  assert.equal(forcedQuality('https://x.test/auto-showroom/?quality=ultra'), null);
  assert.equal(forcedQuality('https://x.test/auto-showroom/'), null);
});

test('tiers only step down, and each step is cheaper', () => {
  assert.equal(nextLowerTier('high'), 'medium');
  assert.equal(nextLowerTier('medium'), 'low');
  assert.equal(nextLowerTier('low'), null);
  const { high, medium, low } = QUALITY_TIERS;
  assert.ok(high.pixelRatio > medium.pixelRatio && medium.pixelRatio > low.pixelRatio);
  assert.ok(high.samples > medium.samples && medium.samples > low.samples);
  assert.equal(low.composer, false);
  assert.equal(low.bloom, false);
});
