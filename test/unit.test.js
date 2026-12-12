// Unit tests of the shared pure modules: pricing, tracking interpolation, order state machine, i18n parity.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validateConfiguration, priceConfiguration } from '../shared/pricing.js';
import { MODELS, DEALERSHIPS, COLORS, WHEELS, INTERIORS, EXTRAS } from '../shared/catalog.js';
import { computeTracking, pointAlong, routeLengths, haversineKm, phasePlan, newClock, reanchor, SPEEDS, STATUSES } from '../shared/tracking.js';
import { applyAction, availableActions } from '../shared/orderState.js';
import en from '../client/src/i18n/en.js';
import es from '../client/src/i18n/es.js';

const T0 = new Date('2030-01-07T09:00:00.000Z');
const at = (ms) => new Date(T0.getTime() + ms);
const order = (dealershipId = 'mad', extra = {}) => ({ dealershipId, speed: 'fast', ...newClock(T0), cancelledAt: null, ...extra });

describe('pricing', () => {
  test('base price plus options and extras', () => {
    const p = priceConfiguration({ modelId: 'bmw-m3-e30', colorId: 'silver', wheelsId: 'original', interiorId: 'original', extras: ['dossier', 'warranty'] });
    assert.equal(p.total, 94900 + 1900 + 0 + 0 + 450 + 2400);
    assert.equal(p.lines.length, 6);
  });

  test('defaults are applied and extras are de-duplicated in a fixed order', () => {
    const r = validateConfiguration({ modelId: 'oldsmobile-cutlass-supreme-350', extras: ['warranty', 'dossier', 'warranty'] });
    assert.ok(r.ok);
    assert.equal(r.value.colorId, 'red');
    assert.equal(r.value.wheelsId, 'original');
    assert.deepEqual(r.value.extras, ['dossier', 'warranty']);
  });

  test('invalid input is reported per field', () => {
    assert.equal(validateConfiguration({}).errors.modelId, 'REQUIRED');
    assert.equal(validateConfiguration({ modelId: 'x' }).errors.modelId, 'INVALID_OPTION');
    assert.equal(validateConfiguration({ modelId: 'porsche-911-turbo-930', wheelsId: 5 }).errors.wheelsId, 'INVALID_OPTION');
    assert.equal(validateConfiguration({ modelId: 'porsche-911-turbo-930', extras: 'dossier' }).errors.extras, 'INVALID_TYPE');
    assert.equal(validateConfiguration({ modelId: 'porsche-911-turbo-930', extras: ['__proto__'] }).errors.extras, 'INVALID_OPTION');
    // a real paint that this car is not offered in
    assert.equal(validateConfiguration({ modelId: 'porsche-911-turbo-930', colorId: 'gold' }).errors.colorId, 'INVALID_OPTION');
    assert.throws(() => priceConfiguration({ modelId: 'nope' }));
  });

  test('every model is priced and ids are unique', () => {
    for (const m of MODELS) assert.equal(priceConfiguration({ modelId: m.id }).lines[0].amount, m.basePrice);
    for (const list of [MODELS, COLORS, WHEELS, INTERIORS, EXTRAS, DEALERSHIPS]) {
      assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    }
  });

  test('every model offers its default paint and only known paints', () => {
    for (const m of MODELS) {
      assert.ok(m.colors.includes(m.defaults.colorId), m.id);
      for (const id of m.colors) assert.ok(COLORS.some((c) => c.id === id), `${m.id}: ${id}`);
    }
  });

  test('the catalogue and the texts are petrol-only (no electric leftovers)', () => {
    // the Range Rover is a car name, not a driving range
    const texts = JSON.stringify([MODELS, EXTRAS, en, es]).replace(/Range Rover|range-rover/g, '');
    // the alternator text may say "electricity"; what must not appear is an electric drivetrain, battery or range
    for (const word of [/battery/i, /bater[ií]a/i, /\bEV\b/, /\belectric\b/i, /el[ée]ctric[oa]s?\b/i, /autonom[ií]a/i, /\brange\b/i, /charging/i, /carga r[aá]pida/i]) {
      assert.doesNotMatch(texts, word);
    }
  });
});

describe('tracking', () => {
  test('haversine distance Madrid–Barcelona is about 505 km', () => {
    const km = haversineKm([40.4168, -3.7038], [41.3874, 2.1686]);
    assert.ok(km > 495 && km < 510, String(km));
  });

  test('pointAlong starts at the factory and ends at the destination', () => {
    for (const d of DEALERSHIPS) {
      assert.deepEqual(pointAlong(d.route, 0), d.route[0]);
      assert.deepEqual(pointAlong(d.route, 1), d.route.at(-1));
      assert.deepEqual(pointAlong(d.route, 7), d.route.at(-1)); // clamped
    }
  });

  test('position is monotonic along the route and distance left only goes down', () => {
    for (const d of DEALERSHIPS) {
      const o = order(d.id);
      const { totalHours } = phasePlan(d.id);
      let lastLeft = Infinity;
      let lastProgress = -1;
      let lastIndex = 0;
      for (let h = 0; h <= totalHours + 5; h += 0.5) {
        const tr = computeTracking(o, at(h * SPEEDS.fast));
        assert.ok(tr.distanceLeftKm <= lastLeft);
        assert.ok(tr.progress >= lastProgress);
        assert.ok(tr.phaseIndex >= lastIndex);
        lastLeft = tr.distanceLeftKm;
        lastProgress = tr.progress;
        lastIndex = tr.phaseIndex;
      }
      const end = computeTracking(o, at((totalHours + 1) * SPEEDS.fast));
      assert.equal(end.status, 'delivered');
      assert.deepEqual(end.position, [d.lat, d.lng]);
      assert.equal(end.distanceLeftKm, 0);
    }
  });

  test('distance along the route matches the sum of its legs', () => {
    const d = DEALERSHIPS.find((x) => x.id === 'svq');
    const cum = routeLengths(d.route);
    assert.ok(cum.at(-1) > 700 && cum.at(-1) < 1100);
  });

  test('a demo order completes in a few minutes at fast speed', () => {
    for (const d of DEALERSHIPS) {
      const minutes = (phasePlan(d.id).totalHours * SPEEDS.fast) / 60000;
      assert.ok(minutes > 1.5 && minutes < 6, `${d.id}: ${minutes}`);
    }
  });

  test('ETA counts down and is null when held', () => {
    const o = order();
    const a = computeTracking(o, at(1000));
    const { totalHours } = phasePlan('mad');
    assert.equal(new Date(a.etaAt).getTime(), T0.getTime() + totalHours * SPEEDS.fast);
    const held = { ...o, ...reanchor(o, at(5000), { held: true }) };
    assert.equal(computeTracking(held, at(999999)).etaAt, null);
    assert.equal(computeTracking(held, at(999999)).simHours, 5000 / SPEEDS.fast);
  });

  test('reanchor keeps the past phase times exact', () => {
    const o = order();
    const prodStart = phasePlan('mad').phases[1].start * SPEEDS.fast;
    const r = reanchor(o, at(prodStart + 7000), { held: true });
    assert.equal(r.phaseTimes.in_production, at(prodStart).toISOString());
    assert.equal(r.anchorElapsedMs, prodStart + 7000);
  });
});

describe('order state machine', () => {
  test('cancel only before transit', () => {
    const o = order();
    assert.ok(applyAction(o, 'cancel', at(1000)).patch.cancelledAt);
    const transit = phasePlan('mad').phases[3].start * SPEEDS.fast;
    assert.equal(applyAction(o, 'cancel', at(transit + 1)).error, 'TOO_LATE_TO_CANCEL');
  });

  test('advance walks through every status in order', () => {
    let o = order();
    const seen = [computeTracking(o, T0).status];
    for (let i = 0; i < STATUSES.length - 1; i += 1) {
      const r = applyAction(o, 'advance', T0);
      o = { ...o, ...r.patch };
      seen.push(computeTracking(o, T0).status);
    }
    assert.deepEqual(seen, STATUSES);
    assert.equal(applyAction(o, 'advance', T0).error, 'ORDER_CLOSED');
    assert.deepEqual(availableActions(computeTracking(o, T0)), { cancel: false, hold: false, resume: false, advance: false });
  });

  test('hold, resume and unknown actions', () => {
    const o = order();
    const held = { ...o, ...applyAction(o, 'hold', at(100)).patch };
    assert.equal(applyAction(held, 'hold', at(200)).error, 'ORDER_HELD');
    assert.equal(applyAction(held, 'advance', at(200)).error, 'ORDER_HELD');
    assert.equal(applyAction(o, 'resume', at(200)).error, 'NOT_HELD');
    assert.equal(applyAction(o, 'toString', at(200)).error, 'UNKNOWN_ACTION');
    const resumed = { ...held, ...applyAction(held, 'resume', at(10000)).patch };
    assert.equal(computeTracking(resumed, at(10100)).simHours, 200 / SPEEDS.fast);
  });

  test('a cancelled order stays cancelled forever', () => {
    const o = order();
    const c = { ...o, ...applyAction(o, 'cancel', at(1000)).patch };
    assert.equal(computeTracking(c, at(1e9)).status, 'cancelled');
    assert.equal(applyAction(c, 'cancel', at(2000)).error, 'ALREADY_CANCELLED');
    assert.equal(applyAction(c, 'advance', at(2000)).error, 'ORDER_CLOSED');
  });
});

describe('catalogue counts and order confirmation', () => {
  test('the docs count the same cars as the data (62 classics + the XL Sport)', async () => {
    const { readFileSync } = await import('node:fs');
    const classics = MODELS.length - 1;
    assert.ok(MODELS.some((m) => m.id !== undefined && m.spin), 'one model is the turntable car');
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    assert.ok(readme.includes(`${classics} real classic cars`));
    assert.ok(readme.includes(`${MODELS.length} models in all`));
    assert.ok(readme.includes(`catalogue of ${MODELS.length} models`));
  });

  test('confirming without the checkbox shows its own accessible message (ES and EN)', async () => {
    const { readFileSync } = await import('node:fs');
    assert.match(es.errors.fields.ACCEPT_REQUIRED, /casilla/);
    assert.match(en.errors.fields.ACCEPT_REQUIRED, /Tick/);
    const src = readFileSync(new URL('../client/src/pages/ConfiguratorPage.jsx', import.meta.url), 'utf8');
    assert.match(src, /acceptSimulation: 'ACCEPT_REQUIRED'/);
    assert.match(src, /id="accept-error"[^>]*role="alert"/);
    assert.match(src, /aria-invalid={fields.acceptSimulation/);
    assert.match(src, /acceptRef\.current\?\.focus\(\)/);
  });
});

describe('i18n', () => {
  const keys = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

  test('English and Spanish have exactly the same keys', () => {
    const a = keys(en).sort();
    const b = keys(es).sort();
    assert.deepEqual(a.filter((k) => !b.includes(k)), [], 'missing in es');
    assert.deepEqual(b.filter((k) => !a.includes(k)), [], 'missing in en');
  });

  test('no empty strings and placeholders match', () => {
    const flat = (obj) => Object.fromEntries(keys(obj).map((k) => [k, k.split('.').reduce((n, p) => n[p], obj)]));
    const fe = flat(en);
    const fs = flat(es);
    for (const [k, v] of Object.entries(fe)) {
      assert.ok(typeof v === 'string' && v.length > 0, `en.${k}`);
      assert.ok(typeof fs[k] === 'string' && fs[k].length > 0, `es.${k}`);
      const vars = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
      assert.deepEqual(vars(fs[k]), vars(v), `placeholders of ${k}`);
    }
  });

  test('every catalogue id has a translated name', () => {
    for (const lang of [en, es]) {
      for (const c of COLORS) assert.ok(lang.colors[c.id], c.id);
      for (const w of WHEELS) assert.ok(lang.wheels[w.id], w.id);
      for (const i of INTERIORS) assert.ok(lang.interiors[i.id], i.id);
      for (const x of EXTRAS) assert.ok(lang.extras[x.id]?.name, x.id);
      for (const m of MODELS) {
        assert.ok(lang.bodies[m.body], `${m.id}: body ${m.body}`);
        assert.ok(lang.catalog.countries[m.country], `${m.id}: country ${m.country}`);
        if (m.specs.layout) assert.ok(lang.specs.layouts[m.specs.layout], `${m.id}: layout ${m.specs.layout}`);
        const y = Number.parseInt(m.years, 10);
        const era = y >= 2000 ? `e${Math.floor(y / 10) * 10}` : `e${Math.floor(y / 10) % 10}0`;
        assert.ok(lang.catalog.eras[era], `${m.id}: era ${era}`);
      }
      for (const s of [...STATUSES, 'cancelled']) assert.ok(lang.status[s], s);
    }
  });
});

describe('catalogue', () => {
  test('one hero car and at least 50 real classics, each with the fields the catalogue page needs', () => {
    const heroes = MODELS.filter((m) => m.hero);
    assert.equal(heroes.length, 1);
    assert.equal(heroes[0].id, 'vw-xl-sport');
    assert.ok(MODELS.length - 1 >= 50, `${MODELS.length - 1} classics`);
    for (const m of MODELS) {
      for (const k of ['make', 'model', 'name', 'years', 'body', 'country']) assert.ok(typeof m[k] === 'string' && m[k], `${m.id}: ${k}`);
      assert.match(m.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, m.id);
      const y = Number.parseInt(m.years, 10);
      assert.ok(y >= 1900 && y <= (m.hero ? 2014 : 2000), `${m.id}: ${m.years}`);
      assert.ok(Number.isInteger(m.basePrice) && m.basePrice > 0, m.id);
      if (m.specs.displacementCc) assert.ok(m.specs.displacementCc > 300 && m.specs.displacementCc < 9000, m.id);
      if (m.specs.powerPs) assert.ok(m.specs.powerPs > 10 && m.specs.powerPs < 700, m.id);
    }
  });

  test('the hero is the 2014 XL Sport concept, with the figures of the Volkswagen press release and the credit of its frames', () => {
    const h = MODELS.find((m) => m.hero);
    assert.equal(h.make, 'Volkswagen');
    assert.equal(h.years, '2014');
    assert.deepEqual(h.specs, {
      engine: 'xlSport', layout: 'vtwin', displacementCc: 1199, powerKw: 147, powerPs: 200, maxRpm: 11000, torqueNm: 134,
      gearbox: 7, gearboxKind: 'dsg', intermediateRatio: 1.86, drive: 'rwd', enginePosition: 'mid', weightKg: 890,
      topSpeedKmh: 270, accel0100: 5.7, lengthMm: 4291, widthMm: 1847, heightMm: 1152, wheelbaseMm: 2424,
    });
    assert.equal(h.source.url, 'https://www.volkswagen-newsroom.com/en/press-releases/world-premiere-of-the-xl-sport-1500');
    assert.equal(h.source.publisher, 'Volkswagen newsroom');
    // its catalogue photos are three stills of the same video, with the same author and licence
    assert.deepEqual(h.photos.map((ph) => ph.view), ['leftFront', 'leftSide', 'rightRear']);
    for (const ph of h.photos) {
      assert.equal(ph.author, 'Thesupermat');
      assert.equal(ph.license, 'CC BY-SA 4.0');
      assert.equal(ph.sourceUrl, h.spin.credit.sourceUrl);
    }
    const c = h.spin.credit;
    assert.equal(c.author, 'Thesupermat');
    assert.equal(c.license, 'CC BY-SA 4.0');
    assert.equal(c.licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0/');
    assert.match(c.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:Volkswagen_XL_sport_/);
    for (const lang of [en, es]) {
      assert.ok(lang.spin.credit && lang.spin.creditEdited, 'credit text');
      assert.match(lang.showroom.title, /Volkswagen XL Sport/);
    }
  });

  test('the Ford Model T is a catalogue car with real photos: only documented figures, no exact year, no 3D model', () => {
    const h = MODELS.find((m) => m.id === 'ford-model-t');
    assert.equal(h.hero, undefined);
    assert.equal(h.spin, undefined);
    assert.equal(h.parts, undefined);
    const s = h.specs;
    assert.deepEqual(
      [s.displacementCc, s.powerHp, s.gearbox, s.gearboxKind, s.drive, s.wheelbaseMm, s.powerKw, s.powerPs, s.seats, s.lengthMm],
      [2896, 20, 2, 'planetary', 'rwd', 2540, undefined, undefined, undefined, undefined],
    );
    assert.equal(h.years, '1908–1927');
  });

  test('photos: every one is shipped, with its credit, an allowed licence and its Commons page', async () => {
    const { statSync } = await import('node:fs');
    const withPhotos = MODELS.filter((m) => m.photos?.length);
    assert.ok(withPhotos.some((m) => m.id === 'ford-model-t'));
    for (const m of withPhotos) {
      assert.ok(m.photos.length <= 7, m.id);
      for (const p of m.photos) {
        for (const f of [p.src, p.card, p.thumb]) {
          const size = statSync(new URL(`../client/public/${f}`, import.meta.url)).size;
          assert.ok(size > 1000 && size < 400 * 1024, `${f}: ${size} bytes`);
        }
        assert.ok(p.author.length > 1, `${m.id}: author`);
        assert.match(p.license, /^(CC0( 1\.0)?|Public domain|CC BY(-SA)? \d(\.\d)?)$/, `${m.id}: ${p.license}`);
        if (p.license.startsWith('CC BY')) assert.match(p.licenseUrl, /^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/\d\.\d\//);
        assert.match(p.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
        assert.ok(en.gallery.views[p.view] && es.gallery.views[p.view], `${m.id}: view ${p.view}`);
        assert.equal(p.resized, true);
      }
    }
    const ford = withPhotos.find((m) => m.id === 'ford-model-t').photos;
    assert.ok(ford.every((p) => p.author === 'Hunini' && p.license === 'CC BY-SA 4.0'));
  });
});

describe('turntable', () => {
  test('direction: a drag, a swipe or the arrow key to the right goes up in frames (the near side follows the pointer)', async () => {
    const { dragDegrees, keyDegrees, TURN_SIGN } = await import('../client/src/spin/turntable.js');
    // in the footage a higher frame moves the side facing the viewer to the right, so right must be positive
    assert.equal(TURN_SIGN, 1);
    assert.ok(dragDegrees(40, 1000) > 0, 'dragging right increases the angle');
    assert.ok(dragDegrees(-40, 1000) < 0, 'dragging left decreases it');
    assert.equal(dragDegrees(40, 1000), -dragDegrees(-40, 1000));
    assert.ok(keyDegrees('ArrowRight') > 0 && keyDegrees('ArrowLeft') < 0);
    assert.equal(keyDegrees('ArrowRight', true), 45);
    assert.equal(keyDegrees('Enter'), null);
  });

  test('load order: the first frame, a coarse ring every 5° outward from it, then all the others exactly once', async () => {
    const { loadOrder } = await import('../client/src/spin/turntable.js');
    const order = loadOrder(360, 0, 72);
    assert.equal(order.length, 360);
    assert.equal(new Set(order).size, 360);
    assert.deepEqual(order.slice(0, 7), [0, 5, 355, 10, 350, 15, 345]);
    assert.ok(order.slice(0, 72).every((i) => i % 5 === 0), 'the coarse ring comes first');
    const fromTen = loadOrder(360, 10, 72);
    assert.deepEqual(fromTen.slice(0, 3), [10, 15, 5]);
    assert.equal(new Set(fromTen).size, 360);
  });

  test('frame loading: with holdAfter only the first stage is requested until resume()', async () => {
    const { FrameSet, firstStageCount } = await import('../client/src/spin/turntable.js');
    assert.equal(firstStageCount(748), 75);
    const requested = [];
    const RealImage = globalThis.Image;
    globalThis.Image = class { set src(u) { requested.push(u); queueMicrotask(() => this.onload()); } };
    try {
      const set = new FrameSet((k) => `f${k}`, 748, { holdAfter: 75 });
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(requested.length, 75, 'nothing beyond the coarse turn');
      assert.ok(set.firstStageDone && !set.released);
      set.resume();
      await new Promise((r) => setTimeout(r, 60));
      assert.equal(set.loaded, 748, 'the rest loads after resume, every frame');
      set.dispose();
    } finally { globalThis.Image = RealImage; }
  });

  test('frame loading: a failed frame is retried twice with a fresh URL; only a lost first or coarse-ring frame is an error', async () => {
    const { FrameSet, isCriticalFrame, RETRY_DELAYS } = await import('../client/src/spin/turntable.js');
    assert.equal(RETRY_DELAYS.length, 2);
    assert.ok(RETRY_DELAYS[1] > RETRY_DELAYS[0], 'backoff');
    assert.ok(isCriticalFrame(0, 748) && isCriticalFrame(10, 748) && isCriticalFrame(740, 748));
    assert.ok(!isCriticalFrame(1, 748) && !isCriticalFrame(13, 748));
    assert.ok(isCriticalFrame(15, 748, 5) && !isCriticalFrame(10, 748, 5));
    // a stand-in for the browser's Image: listed URLs fail that many times, then load
    const failures = new Map();
    const requested = [];
    const RealImage = globalThis.Image;
    globalThis.Image = class {
      set src(url) {
        requested.push(url);
        const key = url.split('?')[0];
        const left = failures.get(key) ?? 0;
        if (left > 0) failures.set(key, left - 1);
        queueMicrotask(() => (left > 0 ? this.onerror() : this.onload()));
      }
    };
    // 300 frames with a 72-frame coarse turn: frames 0, 4, 8… are critical
    const run = (fail) => new Promise((resolve) => {
      for (const [k, v] of Object.entries(fail)) failures.set(k, v);
      const errors = [];
      const set = new FrameSet((k) => `f${k}`, 300, {
        parallel: 4,
        retryDelays: [1, 2],
        onError: (k) => errors.push(k),
      });
      const poll = setInterval(() => { if (set.loaded + set.missing.size === 300) { clearInterval(poll); resolve({ set, errors }); } }, 5);
    });
    try {
      const ok = await run({ f3: 99, f7: 2, f10: 1 });
      assert.equal(ok.set.loaded, 299, 'everything but the frame that never loads');
      assert.deepEqual([...ok.set.missing], [3]);
      assert.deepEqual(ok.errors, [], 'a lost in-between frame is not an error');
      assert.equal(ok.set.failed, false);
      assert.ok(ok.set.get(3), 'covered by its nearest neighbour');
      assert.deepEqual(requested.filter((u) => u.split('?')[0] === 'f3'), ['f3', 'f3?retry=1', 'f3?retry=2']);
      assert.deepEqual(requested.filter((u) => u.split('?')[0] === 'f7'), ['f7', 'f7?retry=1', 'f7?retry=2'], 'loads on the last retry');
      assert.deepEqual(requested.filter((u) => u.split('?')[0] === 'f10'), ['f10', 'f10?retry=1']);
      ok.set.dispose();

      const bad = await run({ f5: 99, f20: 99 });
      assert.deepEqual(bad.errors, [20], 'a lost coarse-ring frame is reported');
      assert.equal(bad.set.failed, true);
      bad.set.dispose();
    } finally {
      globalThis.Image = RealImage;
    }
  });

  test('the hero turntable is the original footage: one sequence of 748 frames (two video frames apart), under 40 MB', async () => {
    const { readFileSync, readdirSync, statSync, existsSync } = await import('node:fs');
    const hero = MODELS.find((m) => m.hero);
    const dir = new URL(`../client/public/${hero.spin.path}/`, import.meta.url);
    const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));
    assert.equal(manifest.frames, hero.spin.frames);
    assert.equal(hero.spin.frames, 748);
    assert.deepEqual([manifest.width, manifest.height], [1600, 900]);
    const files = readdirSync(new URL('orig/', dir)).filter((f) => f.endsWith('.webp')).sort();
    assert.equal(files.length, hero.spin.frames);
    assert.equal(files[0], '000.webp');
    assert.equal(files.at(-1), '747.webp');
    let bytes = 0;
    for (const f of files) {
      const buf = readFileSync(new URL(`orig/${f}`, dir));
      assert.equal(buf.toString('ascii', 8, 12), 'WEBP', f);
      bytes += statSync(new URL(`orig/${f}`, dir)).size;
    }
    assert.ok(bytes <= 40 * 1024 * 1024, `${bytes} bytes`);
    assert.equal(manifest.bytes.orig, bytes);
    // no recoloured sequences any more
    for (const paint of ['blue', 'red', 'silver', 'black']) assert.equal(existsSync(new URL(`${paint}/`, dir)), false, paint);
  });

  test('glide: a throw slows down smoothly and settles onto a whole frame without a jump', async () => {
    const { glide, MOTION } = await import('../client/src/spin/turntable.js');
    const step = 360 / 748;
    let s = { target: 0, velocity: 600 };
    let maxJump = 0;
    let prev = 0;
    let t = 0;
    for (; t < 12; t += 1 / 60) {
      s = glide(s.target, s.velocity, 1 / 60, step);
      maxJump = Math.max(maxJump, Math.abs(s.target - prev));
      prev = s.target;
    }
    // the glide covers about speed / friction degrees, then rests exactly on a frame
    assert.ok(Math.abs(s.target - 600 / MOTION.friction) < 8, String(s.target));
    assert.ok(Math.abs(s.target / step - Math.round(s.target / step)) < 1e-3);
    // never more than the first frame's 10° per display frame, and the settle itself moves under half a frame
    assert.ok(maxJump <= 600 / 60 + 1e-9);
    let q = { target: 0.2, velocity: 0 };
    let worst = 0;
    for (let i = 0; i < 120; i += 1) { const n = glide(q.target, q.velocity, 1 / 60, step); worst = Math.max(worst, Math.abs(n.target - q.target)); q = n; }
    assert.ok(worst < step / 2, String(worst));
  });

  test('no frames of the previous heroes are left in the build', async () => {
    const { existsSync } = await import('node:fs');
    assert.equal(existsSync(new URL('../client/public/spin/porsche-911-930', import.meta.url)), false);
    assert.equal(existsSync(new URL('../client/public/spin/ford-model-t', import.meta.url)), false);
  });
});

describe('render harness (offline)', () => {
  const readGlb = async (url) => {
    const { readFileSync } = await import('node:fs');
    const buf = readFileSync(url);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF');
    return { size: buf.length, json: JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))) };
  };

  test('the offline render harness keeps its Ford test model (never shipped): a glTF with a separate paint material', async () => {
    const { size, json } = await readGlb(new URL('../assets-src/render-public/assets3d/ford-model-t.glb', import.meta.url));
    assert.ok(size < 4.5 * 1024 * 1024, `${size} bytes`);
    assert.ok(json.materials.some((x) => x.name === 'paint'));
  });

});

describe('exploded view (code-drawn schematic)', () => {
  test('every part has a name and one sentence in both languages, and the labelled blocks are parts', async () => {
    const { PART_IDS, LABELLED } = await import('../client/src/despiece/parts.js');
    assert.deepEqual(PART_IDS, ['barrels', 'heads', 'camshafts', 'pistons', 'rods', 'crankshaft', 'crankcase', 'intake', 'exhaust', 'intermediate', 'dsg', 'axle']);
    for (const id of LABELLED) assert.ok(PART_IDS.includes(id), id);
    for (const lang of [en, es]) {
      for (const id of PART_IDS) {
        assert.ok(lang.despiece.names[id]?.length > 2, `name ${id}`);
        assert.ok(lang.despiece.descs[id]?.length > 20, `desc ${id}`);
      }
      for (const k of ['intermediate', 'dsg', 'axle', 'forward']) assert.ok(lang.despiece.labels[k], `label ${k}`);
      assert.ok(lang.despiece.honesty.length > 40);
    }
    assert.match(es.despiece.labels.intermediate, /1,86/);
    assert.match(en.despiece.labels.intermediate, /1\.86/);
  });

  test('the texts invent no internals the press release does not give', () => {
    const all = JSON.stringify([en.despiece, es.despiece]);
    assert.doesNotMatch(all, /desmo|valves? per|válvulas por|\bbore\b|\d ?mm stroke|carrera de|diámetro|firing order|orden de encendido|\d+ ?(valves|válvulas)/i);
  });

  test('slider-crank: the piston is furthest out at top dead centre and closest at bottom dead centre', async () => {
    const { pistonDistance } = await import('../client/src/despiece/schematic.js');
    const top = pistonDistance(0);
    const bottom = pistonDistance(Math.PI);
    assert.ok(Math.abs(top - bottom - 0.2) < 1e-9, 'the stroke is twice the crank radius');
    for (let a = 0.1; a < Math.PI; a += 0.1) {
      const d = pistonDistance(a);
      assert.ok(d < top && d > bottom, String(a));
      assert.ok(Math.abs(d - pistonDistance(-a)) < 1e-12, 'symmetric');
    }
  });

  test('the Ford model is gone from the site; the schematic has its own still', async () => {
    const { existsSync, readdirSync, statSync } = await import('node:fs');
    assert.deepEqual(readdirSync(new URL('../client/public/models/', import.meta.url)), ['xl-sport-drivetrain.webp']);
    const size = statSync(new URL('../client/public/models/xl-sport-drivetrain.webp', import.meta.url)).size;
    assert.ok(size > 5000 && size < 300 * 1024, `${size} bytes`);
    for (const f of ['../client/src/despiece/viewer.js', '../client/src/despiece/config.js', '../scripts/prepare-ford.mjs']) {
      assert.equal(existsSync(new URL(f, import.meta.url)), false, f);
    }
  });
});

describe('paint preview masks', () => {
  test('every mask belongs to a real photo of its car, and only offers paints that car can have', async () => {
    const { paintMaskFor, PAINT_PREVIEW_CARS } = await import('../shared/paintMasks.js');
    const { existsSync } = await import('node:fs');
    const { MODELS: all } = await import('../shared/catalog.js');
    assert.ok(PAINT_PREVIEW_CARS.length >= 1);
    for (const id of PAINT_PREVIEW_CARS) {
      const m = all.find((x) => x.id === id);
      const withMask = m.photos.filter((ph) => paintMaskFor(id, ph.src.split('/').pop().replace('.webp', '')));
      assert.ok(withMask.length >= 1, id);
      for (const ph of withMask) {
        const mask = paintMaskFor(id, ph.src.split('/').pop().replace('.webp', ''));
        assert.ok(existsSync(new URL(`../client/public/${mask.src}`, import.meta.url)), mask.src);
        for (const c of mask.good) assert.ok(m.colors.includes(c) && c !== mask.paint, `${id} ${c}`);
      }
    }
  });
});
