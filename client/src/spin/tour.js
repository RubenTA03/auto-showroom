// The home's scroll tour into the dealership ("Recorrido", components/Dealership.jsx): pure functions that turn the
// scroll progress of the pinned section (p, 0..1) into the camera of the scene, the visibility of each stop's text
// and the figures that count up. No DOM here, so the mapping is unit-tested (test/tour.test.js). Nothing moves
// unless the visitor scrolls: p comes from the native scroll position, never from a timer. The moves fill most of
// each stop's scroll; the short rests on a stop keep a slow creep and small ambient motion (dealerAmbient).

const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Ease in and out (cubic): the car starts and settles gently between two stops. */
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Ease out (cubic): counters run fast first and land softly on their value. */
export const easeOut = (t) => 1 - (1 - t) ** 3;

/** Share of the scroll, around each stop, in which the big moves (doors, walk, camera, panel) rest (each side).
 *  Short on purpose: most of each stop's scroll is movement, and even the rest is not still (CREEP, ambient). */
export const HOLD = 0.04;
/** Share of the scroll, around each stop, in which its text card is fully shown (each side): a bit longer than the
 *  rest of the scene, so the card stays readable while the next move begins. */
export const TEXT_HOLD = 0.055;
/** Part of every move that runs linearly with the scroll instead of eased: during the rests the camera, the doors
 *  and the panel keep creeping (a few per cent), so a wheel notch never lands on a frozen frame. */
export const CREEP = 0.12;
/** How far (px) a text card drifts up while it is fully shown, so it slides on with the scroll. */
export const CARD_DRIFT = 14;

/** Centre of stop i out of n, on the 0..1 progress. */
export const stopCentre = (i, n) => (n <= 1 ? 0 : i / (n - 1));

/** An eased move from 0 to 1 over [a, b] with a linear CREEP over the wider [lo, hi] (the stops on each side), so it
 *  is exactly 0 / 1 on the stops and never quite still between them. */
function move(p, a, b, lo, hi) {
  return (1 - CREEP) * easeInOut(segment(p, a, b)) + CREEP * segment(p, lo, hi);
}

/**
 * The angle (degrees, the turntable's unbounded convention) for progress p over the stops' angles: exactly on a
 * stop's angle at its centre, an eased turn in between (resting HOLD each side, but for the slow CREEP).
 */
export function angleAt(p, angles) {
  return valueAt(p, angles);
}

/** The same for any value held on each stop (the camera's position along the showroom, for one). */
export function valueAt(p, angles) {
  const n = angles.length;
  if (n === 1) return angles[0];
  const q = clamp01(p);
  const gap = 1 / (n - 1);
  const i = Math.min(n - 2, Math.floor(q / gap));
  const t = move(q, i * gap + HOLD, (i + 1) * gap - HOLD, i * gap, (i + 1) * gap);
  return angles[i] + (angles[i + 1] - angles[i]) * t;
}

/** How visible stop i's text is at progress p (1 within TEXT_HOLD of its centre, 0 halfway to the next stop). */
export function stopWeight(p, i, n) {
  if (n <= 1) return 1;
  const gap = 1 / (n - 1);
  const half = gap / 2;
  const d = Math.abs(clamp01(p) - stopCentre(i, n));
  return clamp01(1 - (d - TEXT_HOLD) / (half - TEXT_HOLD));
}

/** Vertical offset (px) of stop i's card: it rises in from below, keeps drifting up while shown, leaves upwards. */
export function textOffset(p, i, n) {
  if (n <= 1) return 0;
  const half = 1 / (n - 1) / 2;
  const d = clamp01(p) - stopCentre(i, n);
  const w = stopWeight(p, i, n);
  return (1 - w) * 24 * (d < 0 ? 1 : -1) - (Math.max(-half, Math.min(half, d)) / half) * CARD_DRIFT;
}

/** The stop nearest to progress p (the one the rail marks as current). */
export const currentStop = (p, n) => (n <= 1 ? 0 : Math.round(clamp01(p) * (n - 1)));

/**
 * A figure of stop i counting up with the scroll: 0 when the previous stop's text has gone (halfway between the
 * two), the full value when the car reaches stop i, and it stays there after. Rounded to `decimals`.
 */
export function countAt(p, i, n, value, decimals = 0) {
  const gap = n <= 1 ? 1 : 1 / (n - 1);
  const start = stopCentre(i, n) - gap / 2;
  const end = stopCentre(i, n) - HOLD;
  const t = end <= start ? 1 : clamp01((clamp01(p) - start) / (end - start));
  const f = 10 ** decimals;
  return Math.round(value * easeOut(t) * f) / f;
}

/** The scroll position (px from the top of the page) that shows stop i, for a section at `top` of `height` px. */
export function scrollForStop(i, n, top, height, viewport) {
  return Math.round(top + stopCentre(i, n) * Math.max(0, height - viewport));
}

/** Progress p of a pinned section from the page's scroll position. */
export function progressOf(scrollY, top, height, viewport) {
  const run = height - viewport;
  return run <= 0 ? 0 : clamp01((scrollY - top) / run);
}

/** 0 before a, 1 after b, linear in between. */
export const segment = (p, a, b) => clamp01((p - a) / (b - a));

/** Height of the dealership track, in svh (styles.css .dealer-track; a test checks they match): one screen for the
 *  pinned stage plus about half a screen of scroll per stop. */
export const DEALER_TRACK_SVH = 360;

/** The stops of the dealership tour, in order (Dealership.jsx). */
export const DEALER_STOPS = ['street', 'doors', 'car1', 'car2', 'xl', 'engine'];

/** Where the camera stands, in bays along the showroom (0 = the reception, 1 and 2 = the two catalogue cars,
 *  3 = the XL Sport), at each stop. */
export const DEALER_CAM = [0, 0, 1, 2, 3, 3];

/**
 * The whole scene at progress p: how far the doors have slid open (0..1), the light sweeping over the glass (0..1),
 * the walk through the doorway (0..1: the façade grows and fades, the showroom grows into place), the camera along
 * the showroom (bays), and how far the XL Sport's panel has opened onto the engine (0..1).
 */
export function dealerScene(p) {
  const n = DEALER_STOPS.length;
  const gap = 1 / (n - 1);
  // the doors start on the very first notch (no rest before them: the façade is where the visitor arrives)
  const doors = move(p, 0, gap - HOLD / 2, 0, gap);
  const sweep = segment(p, 0, 1.5 * gap);
  const walk = move(p, gap + HOLD * 0.5, 2 * gap - HOLD, gap, 2 * gap);
  const engine = move(p, 4 * gap + HOLD * 0.6, 5 * gap - HOLD * 0.6, 4 * gap, 5 * gap);
  return {
    doors,
    sweep,
    walk,
    facadeScale: 1 + 2.6 * walk ** 1.6,
    facadeOpacity: 1 - segment(walk, 0.62, 0.96),
    hallScale: 0.62 + 0.38 * walk,
    cam: valueAt(p, DEALER_CAM),
    engine,
  };
}

/**
 * The small things that move with the scroll around every stop (CSS custom properties on the stage, used only in
 * transform and opacity): `sway` (-1..1) is 0 on each stop and changes fastest there, so the plants lean, the lamps'
 * glow breathes, the spotlight drifts and the hall dollies in slightly while the big moves rest; `drift` is the plain
 * progress (the clouds over the façade). Both are exact functions of p: back on a stop, the frame is the same.
 */
export function dealerAmbient(p) {
  const q = clamp01(p);
  return { sway: Math.sin(2 * Math.PI * q * (DEALER_STOPS.length - 1)), drift: q };
}
