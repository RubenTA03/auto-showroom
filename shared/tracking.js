// Delivery tracking as a deterministic simulation.
//
// Nothing is "moved" by a background job. The position and status of an order are computed from its
// clock fields and the current time, so the server (API mode) and the browser (demo mode) always agree
// and the result is the same no matter how often it is asked for.
//
// Clock model (stored on the order):
//   anchorAt         ISO time of the last clock change (creation, hold, resume, admin advance)
//   anchorElapsedMs  simulated "effective" milliseconds already elapsed at anchorAt
//   held             true while an admin has paused the order (the clock stops)
//   phaseTimes       { status: ISO } real time each status was reached, recorded when the clock is re-anchored
// Effective elapsed time at `now` = anchorElapsedMs + (held ? 0 : now - anchorAt).
//
// Times are "demo time": one simulated hour of logistics passes in a second or two of real time.

import { DEALERSHIPS, FACTORY, dealershipById } from './catalog.js';

export const STATUSES = ['confirmed', 'in_production', 'quality_check', 'in_transit', 'at_dealership', 'delivered'];

/** Real milliseconds per simulated hour. 'fast': a whole order takes about 2–3 minutes. */
export const SPEEDS = { fast: 1500, slow: 6000 };

/** Simulated hours spent in each status (transit depends on the distance). */
export const PHASE_HOURS = { confirmed: 8, in_production: 36, quality_check: 12, at_dealership: 16 };
export const TRANSIT_KMH = 20; // average for a car carrier including loading, rest stops and night stops

const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km between two [lat, lng] points. */
export function haversineKm([lat1, lng1], [lat2, lng2]) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Cumulative distances along a route of [lat, lng] waypoints. */
export function routeLengths(route) {
  const cum = [0];
  for (let i = 1; i < route.length; i += 1) cum.push(cum[i - 1] + haversineKm(route[i - 1], route[i]));
  return cum;
}

/** Point at fraction p (0..1) of the route's length, linear between waypoints. */
export function pointAlong(route, p) {
  const cum = routeLengths(route);
  const total = cum[cum.length - 1];
  const target = Math.min(Math.max(p, 0), 1) * total;
  if (target <= 0) return [...route[0]];
  for (let i = 1; i < route.length; i += 1) {
    if (target <= cum[i]) {
      const seg = cum[i] - cum[i - 1];
      const t = seg === 0 ? 0 : (target - cum[i - 1]) / seg;
      return [route[i - 1][0] + (route[i][0] - route[i - 1][0]) * t, route[i - 1][1] + (route[i][1] - route[i - 1][1]) * t];
    }
  }
  return [...route[route.length - 1]];
}

/** The phases of one order with their start and end in simulated hours. */
export function phasePlan(dealershipId) {
  const dealer = dealershipById(dealershipId) ?? DEALERSHIPS[0];
  const km = routeLengths(dealer.route).at(-1);
  const hours = { ...PHASE_HOURS, in_transit: Math.max(6, Math.round(km / TRANSIT_KMH)) };
  let t = 0;
  const phases = STATUSES.slice(0, -1).map((status) => {
    const start = t;
    t += hours[status];
    return { status, start, end: t };
  });
  phases.push({ status: 'delivered', start: t, end: t });
  return { phases, totalHours: t, km, dealer };
}

const ms = (iso) => new Date(iso).getTime();

/** Effective elapsed milliseconds of the order's clock at `now`. Never negative. */
export function elapsedMs(order, now) {
  const running = order.held ? 0 : Math.max(0, now.getTime() - ms(order.anchorAt));
  return Math.max(0, order.anchorElapsedMs + running);
}

/**
 * Everything the tracker shows, computed from the order and the time.
 * Returns status, current position on the route, distance left, ETA and the timeline.
 */
export function computeTracking(order, nowInput = new Date()) {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const msPerHour = SPEEDS[order.speed] ?? SPEEDS.fast;
  const { phases, totalHours, km, dealer } = phasePlan(order.dealershipId);
  const simHours = elapsedMs(order, now) / msPerHour;
  let index = phases.findIndex((p) => simHours < p.end);
  if (index === -1) index = phases.length - 1; // past the last phase: delivered
  const transit = phases[STATUSES.indexOf('in_transit')];
  const progress = Math.min(1, Math.max(0, (simHours - transit.start) / (transit.end - transit.start)));
  const cancelled = Boolean(order.cancelledAt);
  const status = cancelled ? 'cancelled' : phases[index].status;
  const delivered = status === 'delivered';
  const stopped = cancelled || order.held;
  const hoursLeft = Math.max(0, totalHours - simHours);
  const transitHoursLeft = Math.max(0, transit.end - Math.max(simHours, transit.start));

  // When a status is (or will be) reached: recorded times for the past, projected times for the future.
  const realAt = (h) => new Date(ms(order.anchorAt) + (h * msPerHour - order.anchorElapsedMs)).toISOString();
  const timeline = phases.map((p) => {
    const reached = simHours >= p.start;
    let at = order.phaseTimes?.[p.status] ?? null;
    if (!at && reached) at = realAt(p.start);
    if (!at && !reached && !stopped) at = realAt(p.start);
    return { status: p.status, reached, at, expected: !reached, simStartHours: p.start };
  });

  return {
    status,
    phaseIndex: index,
    held: Boolean(order.held) && !cancelled,
    cancelled,
    simHours: Math.min(simHours, totalHours),
    totalHours,
    progress,
    position: pointAlong(dealer.route, progress),
    distanceKm: Math.round(km),
    distanceLeftKm: Math.round(km * (1 - progress)),
    // ETA: real time when it will be delivered; null when the clock is stopped or the order is finished.
    etaAt: stopped || delivered ? null : realAt(totalHours),
    simHoursLeft: delivered || cancelled ? 0 : hoursLeft,
    transitSimHoursLeft: transitHoursLeft,
    msPerSimHour: msPerHour,
    timeline,
    from: { name: FACTORY.name, city: FACTORY.city, lat: FACTORY.lat, lng: FACTORY.lng },
    to: { id: dealer.id, name: dealer.name, city: dealer.city, lat: dealer.lat, lng: dealer.lng },
    route: dealer.route,
  };
}

/**
 * Re-anchors the clock at `now` (used by hold, resume, advance and cancel).
 * Records the real time of every status reached so far, so the timeline keeps exact past times.
 * `jumpToHours` moves the clock forward to that simulated hour (admin "advance").
 */
export function reanchor(order, now, { held = order.held, jumpToHours } = {}) {
  const msPerHour = SPEEDS[order.speed] ?? SPEEDS.fast;
  const { phases } = phasePlan(order.dealershipId);
  let elapsed = elapsedMs(order, now);
  const phaseTimes = { ...(order.phaseTimes ?? {}) };
  const nowIso = now.toISOString();
  for (const p of phases) {
    if (!phaseTimes[p.status] && elapsed >= p.start * msPerHour) {
      phaseTimes[p.status] = new Date(ms(order.anchorAt) + (p.start * msPerHour - order.anchorElapsedMs)).toISOString();
    }
  }
  if (jumpToHours !== undefined && jumpToHours * msPerHour > elapsed) {
    elapsed = jumpToHours * msPerHour;
    for (const p of phases) if (!phaseTimes[p.status] && elapsed >= p.start * msPerHour) phaseTimes[p.status] = nowIso;
  }
  return { anchorAt: nowIso, anchorElapsedMs: Math.round(elapsed), held: Boolean(held), phaseTimes };
}

/** Clock fields of a brand-new order. */
export function newClock(now) {
  const iso = now.toISOString();
  return { anchorAt: iso, anchorElapsedMs: 0, held: false, phaseTimes: { confirmed: iso } };
}
