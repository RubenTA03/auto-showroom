// The home's scroll tour: progress -> angle, stop texts and counters (client/src/spin/tour.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { angleAt, stopWeight, currentStop, countAt, scrollForStop, progressOf, HOLD, CREEP, stopCentre, dealerScene, dealerAmbient, textOffset, DEALER_STOPS, DEALER_TRACK_SVH } from '../client/src/spin/tour.js';

const ANGLES = [0, -30, -80, -120];
const N = ANGLES.length;

test('the car lands exactly on each stop, only creeps near it and turns between them, eased and monotonic', () => {
  const gap = 1 / (N - 1);
  for (let i = 0; i < N; i++) {
    const c = stopCentre(i, N);
    assert.equal(angleAt(c, ANGLES), ANGLES[i], `stop ${i}`);
    for (const d of [-HOLD, -HOLD / 2, HOLD / 2, HOLD]) {
      const p = Math.min(1, Math.max(0, c + d));
      const step = Math.max(Math.abs(ANGLES[Math.min(N - 1, i + 1)] - ANGLES[i]), Math.abs(ANGLES[i] - ANGLES[Math.max(0, i - 1)]));
      assert.ok(Math.abs(angleAt(p, ANGLES) - ANGLES[i]) <= CREEP * (HOLD / gap) * step + 1e-9, `stop ${i} only creeps at p=${p}`);
    }
  }
  let prev = angleAt(0, ANGLES);
  for (let p = 0; p <= 1.0001; p += 0.002) {
    const a = angleAt(p, ANGLES);
    assert.ok(a <= prev + 1e-9, `never turns back (p=${p.toFixed(3)})`);
    assert.ok(prev - a < 1.6, `no jump between neighbouring scroll positions (p=${p.toFixed(3)})`);
    prev = a;
  }
  // halfway between two stops: halfway between their angles (the easing is symmetric)
  assert.ok(Math.abs(angleAt(1 / 6, ANGLES) - (ANGLES[0] + ANGLES[1]) / 2) < 1e-9);
  // outside 0..1 it stays on the first / last stop
  assert.equal(angleAt(-0.5, ANGLES), 0);
  assert.equal(angleAt(1.5, ANGLES), -120);
});

test('stop texts: fully shown while the car holds, gone halfway to the next, one current stop at a time', () => {
  for (let i = 0; i < N; i++) {
    assert.equal(stopWeight(stopCentre(i, N), i, N), 1);
    for (let j = 0; j < N; j++) if (j !== i) assert.equal(stopWeight(stopCentre(i, N), j, N), 0);
  }
  assert.equal(stopWeight(1 / 6, 0, N), 0);
  assert.equal(stopWeight(1 / 6, 1, N), 0);
  assert.ok(stopWeight(0.12, 0, N) > 0 && stopWeight(0.12, 0, N) < 1);
  assert.deepEqual([0, 0.1, 0.2, 0.5, 0.9, 1].map((p) => currentStop(p, N)), [0, 0, 1, 2, 3, 3]);
});

test('counters count up with the scroll (not a timer) and land on the exact figure', () => {
  // the top speed belongs to stop 2
  assert.equal(countAt(stopCentre(1, N), 2, N, 270), 0);
  assert.equal(countAt(stopCentre(2, N) - HOLD, 2, N, 270), 270);
  assert.equal(countAt(1, 2, N, 270), 270);
  const mid = countAt(stopCentre(2, N) - HOLD - 0.06, 2, N, 270);
  assert.ok(mid > 0 && mid < 270);
  assert.equal(countAt(stopCentre(2, N), 2, N, 5.7, 1), 5.7);
  assert.equal(countAt(stopCentre(3, N), 3, N, 1199), 1199);
  // grows with p
  let prev = -1;
  for (let p = 0.3; p <= 0.7; p += 0.01) { const v = countAt(p, 2, N, 270); assert.ok(v >= prev); prev = v; }
});

test('rail positions and scroll progress are inverse of each other', () => {
  const top = 900; const height = 4200; const vh = 1000;
  for (let i = 0; i < N; i++) {
    const y = scrollForStop(i, N, top, height, vh);
    assert.ok(Math.abs(progressOf(y, top, height, vh) - stopCentre(i, N)) < 0.001);
    assert.equal(currentStop(progressOf(y, top, height, vh), N), i);
  }
  assert.equal(progressOf(0, top, height, vh), 0);
  assert.equal(progressOf(99999, top, height, vh), 1);
});

test('dealership: doors shut outside, open before the walk, the façade gone inside, the engine only at the last stop', () => {
  const n = DEALER_STOPS.length;
  const at = (i) => dealerScene(stopCentre(i, n));
  assert.equal(at(0).doors, 0);
  assert.equal(at(0).walk, 0);
  assert.equal(at(1).doors, 1);
  assert.equal(at(1).walk, 0);
  assert.equal(at(2).walk, 1);
  assert.equal(at(2).facadeOpacity, 0);
  assert.equal(at(2).hallScale, 1);
  for (let i = 0; i < n - 1; i++) assert.equal(at(i).engine, 0);
  assert.equal(at(n - 1).engine, 1);
  let last = -1;
  for (let k = 0; k <= 400; k++) { const s = dealerScene(k / 400); for (const key of ['doors', 'walk', 'engine', 'cam']) assert.ok(Number.isFinite(s[key])); assert.ok(s.cam >= last - 1e-9); last = s.cam; }
});

test('the track is short and never still: the first notch moves the scene, every pixel of scroll changes something', () => {
  const css = readFileSync(new URL('../client/src/styles.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`\\.dealer-track \\{[^}]*height: ${DEALER_TRACK_SVH}svh`), 'styles.css uses DEALER_TRACK_SVH');
  assert.ok(DEALER_TRACK_SVH >= 300 && DEALER_TRACK_SVH <= 400);
  const n = DEALER_STOPS.length;
  const vh = 900;
  const run = ((DEALER_TRACK_SVH - 100) / 100) * vh;
  assert.ok(run / (n - 1) <= vh, 'at most one screen of scroll per stop');
  // the big moves rest at most 30 % of a screen around a stop
  assert.ok(2 * HOLD * run <= 0.3 * vh);
  // one wheel notch (100 px) from the first stop: the doors are already moving
  const first = dealerScene(100 / run);
  assert.ok(first.doors > 0.03 && first.sweep > 0.02);
  const key = (p) => { const s = dealerScene(p); const a = dealerAmbient(p); return [s.doors, s.sweep, s.walk, s.cam, s.engine, a.sway].map((v) => v.toFixed(4)).join(); };
  let prev = key(0);
  for (let y = 4; y <= run; y += 4) { const k = key(y / run); assert.notEqual(k, prev, `something moves at ${y}px`); prev = k; }
});

test('hold-time motion: zero on every stop (rail jumps land on the same frame), small, and the card drifts up', () => {
  const n = DEALER_STOPS.length;
  for (let i = 0; i < n; i++) assert.ok(Math.abs(dealerAmbient(stopCentre(i, n)).sway) < 1e-9);
  for (let k = 0; k <= 200; k++) { const a = dealerAmbient(k / 200); assert.ok(Math.abs(a.sway) <= 1 && a.drift >= 0 && a.drift <= 1); }
  for (let i = 0; i < n; i++) {
    assert.ok(Math.abs(textOffset(stopCentre(i, n), i, n)) < 1e-9);
    let last = Infinity;
    for (let k = -50; k <= 50; k++) {
      const p = stopCentre(i, n) + (k / 50) * (0.5 / (n - 1));
      if (p < 0 || p > 1) continue;
      const y = textOffset(p, i, n);
      assert.ok(y <= last + 1e-9, `card ${i} only moves up (p=${p.toFixed(3)})`);
      last = y;
    }
  }
});
