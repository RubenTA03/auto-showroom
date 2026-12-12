// The home page's car: a turntable of photographic frames drawn on a 2D canvas (no WebGL, no three.js).
// The frames are the original video, untouched: every second frame of one hand-held walk round the car (748 per
// lap, about 0.48° apart), only resized and saved as WebP (assets-src/video/vw-xl-sport/pipeline/README.md).
//
// - The whole frame is always shown (the canvas has the frames' 16:9 shape), so nothing of the car is ever cut;
//   only the visitor's own zoom crops into it.
// - Loading: the first frame, then a coarse turn (one frame in ten, 75 of the 748), then every second frame (about 1°), then
//   the rest, outwards from the current view. A frame not loaded yet is replaced by the nearest one that is. A failed
//   frame is retried twice; the error is shown only if the first frame or one of the coarse turn cannot load.
// - Rotation: only when the visitor turns it (drag, arrow keys); it never turns by itself. The pointer moves a
//   target angle; the displayed angle follows it through a critically damped spring. After a drag the target keeps
//   the release speed and slows down slowly (a long glide), then eases onto the nearest frame.
// - Fractional positions: between two frames the canvas shows both, the second one over the first with the
//   fractional part as its opacity, so slow movement and the settling are continuous instead of frame by frame.
//   The frames are only 80 ms of video apart, so the blend does not double the wheels.
// - prefers-reduced-motion: no inertia, no easing (the car follows the pointer directly).

/** Frames of the first, coarse turn, roughly (748 / 72 rounds to one frame in ten, so 75 of them). */
const COARSE = 72;
const FILL = '#0b0e13';
/** Wait (ms) after the first stage before the rest of the lap loads by itself, if the car is on screen. */
const IDLE_MS = 5000;
/** Frames of the first stage: frame 0 plus one in ten (75 of 748). */
export const firstStageCount = (count, coarse = COARSE) => Math.ceil(count / Math.max(1, Math.round(count / coarse)));

/** Order of the requests: `start`, then every count/coarse-th frame, then every second one, then the rest (each
 *  tier spreading out from `start` in both directions). */
export function loadOrder(count, start = 0, coarse = COARSE) {
  const seen = new Set();
  const order = [];
  const push = (i) => { const k = ((i % count) + count) % count; if (!seen.has(k)) { seen.add(k); order.push(k); } };
  push(start);
  const tiers = [Math.max(1, Math.round(count / coarse)), 2, 1];
  for (const every of tiers) {
    for (let d = 0; d <= count / 2; d += every) { push(start + d); push(start - d); }
  }
  return order;
}

/** Waits (ms) before the retries of a frame that failed to load: two retries, the second one later. */
export const RETRY_DELAYS = [400, 1500];

/** Whether a frame is needed to show the car at all: the first one and those of the coarse turn. Only these
 *  report an error; any other frame that still fails after its retries is covered by its nearest loaded neighbour. */
export function isCriticalFrame(k, count, start = 0, coarse = COARSE) {
  const every = Math.max(1, Math.round(count / coarse));
  return (((k - start) % count) + count) % count % every === 0;
}

/** One sequence of frames, loaded progressively with a few parallel requests. A frame that fails is retried
 *  (RETRY_DELAYS) before giving up; onError is called only when a critical frame (isCriticalFrame) is lost. */
export class FrameSet {
  constructor(urlFor, count, { onFrame, onError, start = 0, parallel = 6, retryDelays = RETRY_DELAYS, holdAfter = Infinity } = {}) {
    this.images = new Array(count).fill(null);
    this.loaded = 0;
    this.count = count;
    this.start = start;
    this.failed = false;
    this.missing = new Set();
    this.queue = loadOrder(count, start);
    this.urlFor = urlFor;
    this.onFrame = onFrame;
    this.onError = onError;
    this.retryDelays = retryDelays;
    this.timers = new Set();
    this.disposed = false;
    // holdAfter: only this many frames are requested until resume() (the first frame and the coarse turn); the rest
    // of the lap waits for the visitor to reach for the car, or for an idle moment. Nothing is skipped or lowered.
    this.holdAfter = holdAfter;
    this.released = holdAfter >= count;
    this.started = 0;
    this.active = 0;
    this.parallel = parallel;
    this.#pump();
  }

  /** Whether the frames of the first stage are all settled (loaded or given up). */
  get firstStageDone() { return this.released || this.loaded + this.missing.size >= this.holdAfter; }

  /** Lets the remaining frames load (idempotent). */
  resume() { if (!this.released) { this.released = true; this.#pump(); } }

  #pump() {
    while (!this.disposed && this.active < this.parallel && this.queue.length && (this.released || this.started < this.holdAfter)) {
      this.active += 1;
      this.started += 1;
      this.#load(this.queue.shift(), 0);
    }
  }

  #next() {
    if (this.disposed) return;
    this.active -= 1;
    this.#pump();
  }

  #load(k, attempt) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (this.disposed) return;
      const done = () => { this.images[k] = img; this.loaded += 1; this.onFrame?.(k); this.#next(); };
      if (img.decode) img.decode().then(done, done); else done();
    };
    img.onerror = () => {
      if (this.disposed) return;
      if (attempt < this.retryDelays.length) {
        // keep this request slot and try the same frame again a little later (a fresh URL, so no cached failure)
        const t = setTimeout(() => { this.timers.delete(t); if (!this.disposed) this.#load(k, attempt + 1); }, this.retryDelays[attempt]);
        this.timers.add(t);
        return;
      }
      this.missing.add(k);
      if (isCriticalFrame(k, this.count, this.start)) { this.failed = true; this.onError?.(k); }
      this.#next();
    };
    const url = this.urlFor(k);
    img.src = attempt ? `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}` : url;
  }

  /** The frame k, or the nearest loaded frame (null if none yet). */
  get(k) {
    if (this.images[k]) return this.images[k];
    for (let d = 1; d <= this.count / 2; d += 1) {
      const a = this.images[(k + d) % this.count] ?? this.images[(k - d + this.count) % this.count];
      if (a) return a;
    }
    return null;
  }

  dispose() {
    this.disposed = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.images = [];
    this.queue = [];
  }
}

/** Direction of turning. In this footage a higher frame number moves the side of the car facing the viewer to the
 *  right (frame 0 shows the rear on the left, frame 60 has it in the centre), so a drag to the right, the right
 *  arrow key and a swipe to the right all go up in frames: the near side of the car follows the pointer. */
export const TURN_SIGN = 1;

/** Degrees for a horizontal drag of dx pixels on a viewer w pixels wide (a full lap per lapPerWidth widths). */
export function dragDegrees(dx, w) {
  return TURN_SIGN * dx * (360 / (Math.max(320, w) * MOTION.lapPerWidth));
}

/** Degrees for an arrow key (null for other keys): right turns like a drag to the right. */
export function keyDegrees(key, big = false) {
  const step = big ? 45 : 10;
  return key === 'ArrowRight' ? TURN_SIGN * step : key === 'ArrowLeft' ? -TURN_SIGN * step : null;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

/** Motion constants (exported for the tests). */
export const MOTION = {
  /** spring stiffness of the displayed angle (rad/s), critically damped */
  omega: 11,
  /** inertia: the release speed decays as exp(-friction * t), so a throw glides about speed / friction degrees */
  friction: 1.1,
  /** fastest throw, deg/s */
  maxSpeed: 900,
  /** below this speed (deg/s) the glide hands over to the settle */
  settleSpeed: 4,
  /** settle: rate (1/s) at which the target eases onto the nearest whole frame */
  settleRate: 4,
  /** a full turn per this many canvas widths of drag */
  lapPerWidth: 1,
};

/** One step of the glide (pure, for the tests): returns the new { target, velocity }. */
export function glide(target, velocity, dt, step, m = MOTION) {
  if (Math.abs(velocity) > m.settleSpeed) {
    return { target: target + velocity * dt, velocity: velocity * Math.exp(-m.friction * dt) };
  }
  // the last of the movement: ease onto the nearest whole frame, continuously (no jump to it)
  const rest = Math.round(target / step) * step;
  const next = Math.abs(rest - target) < 0.0005 ? rest : ease(target, rest, m.settleRate, dt);
  return { target: next, velocity: 0 };
}

export class Turntable {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} o { frames, urlFor(k), reducedMotion, center: {x, y} (zoom centre, fractions), onChange, onInteract, onError }
   */
  constructor(canvas, o) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.o = o;
    this.count = o.frames;
    this.step = 360 / this.count;
    this.center = o.center ?? { x: 0.5, y: 0.55 };
    this.angle = 0; // displayed, degrees (unbounded)
    this.target = 0;
    this.velocity = 0; // deg/s of the target after a drag (inertia)
    this.spin = 0; // deg/s of the displayed angle (the spring's state)
    this.touched = false;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.running = false;
    this.visible = true;
    this.last = 0;
    this.loop = (now) => this.#tick(now);
    // The first stage (frame 0 and the coarse turn, ~3.5 MB) loads at once; the other frames start when the visitor
    // reaches for the car (pointer over it, touch, key, drag) or, while it is on screen, a few seconds after the first stage.
    this.frames = new FrameSet((k) => o.urlFor(k), this.count, {
      holdAfter: o.deferRest === false ? Infinity : firstStageCount(this.count),
      onFrame: () => {
        this.dirty = true; this.wake(); this.#report();
        if (this.frames.firstStageDone && !this.idleTimer) this.#armIdle();
      },
      onError: () => o.onError?.(),
    });
    this.resize();
    this.wake();
  }

  #armIdle() {
    this.idleTimer = setTimeout(() => { if (this.visible) this.frames.resume(); else this.#armIdle(); }, IDLE_MS);
  }

  /** Starts loading the rest of the lap now (the visitor is reaching for the car). */
  prefetch() { this.frames?.resume(); }

  /** Position in frames, 0..count (fractional). */
  get position() { return (((this.angle / this.step) % this.count) + this.count) % this.count; }

  get frameIndex() { return Math.round(this.position) % this.count; }

  setZoom(z) {
    this.zoomTarget = z;
    if (this.o.reducedMotion) this.zoom = z;
    this.dirty = true;
    this.wake();
  }

  /** The visitor has turned the car (first time only: the hint goes away). */
  #touch() { if (!this.touched) { this.touched = true; this.o.onInteract?.(); } }

  /** Turn by `deg` degrees (keyboard), eased towards the new target. */
  nudge(deg) {
    this.#touch();
    this.prefetch();
    this.velocity = 0;
    this.target += deg;
    if (this.o.reducedMotion) this.angle = this.target;
    this.wake();
  }

  /** Pointer drag: `dx` pixels since the last move, `dt` seconds. */
  drag(dx, dt) {
    this.#touch();
    const deg = dragDegrees(dx, this.canvas.clientWidth);
    this.target += deg;
    // release speed: a short moving average of the pointer's speed (in deg/s)
    if (dt > 0) this.velocity = this.velocity * 0.5 + (deg / Math.max(dt, 1 / 240)) * 0.5;
    if (this.o.reducedMotion) this.angle = this.target;
    this.lastMove = performance.now();
    this.wake();
  }

  release() {
    this.dragging = false;
    // a pointer held still before letting go throws nothing
    if (this.o.reducedMotion || performance.now() - (this.lastMove ?? 0) > 90) this.velocity = 0;
    this.velocity = clamp(this.velocity, -MOTION.maxSpeed, MOTION.maxSpeed);
    this.wake();
  }

  grab() { this.prefetch(); this.velocity = 0; this.dragging = true; this.lastMove = performance.now(); }

  setVisible(v) { this.visible = v; if (v) this.wake(); }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.dirty = true;
    this.wake();
  }

  wake() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  #tick(now) {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const before = [this.angle, this.zoom];
    if (!this.dragging) {
      const g = glide(this.target, this.velocity, dt, this.step);
      this.target = g.target;
      this.velocity = g.velocity;
    }
    if (this.o.reducedMotion) this.angle = this.target;
    else {
      // critically damped spring towards the target (exact step for any dt: no overshoot, frame-rate independent)
      const w = MOTION.omega;
      const x = this.angle - this.target;
      const e = Math.exp(-w * dt);
      const c = this.spin + w * x;
      const nx = (x + c * dt) * e;
      this.spin = (this.spin - w * c * dt) * e;
      this.angle = this.target + nx;
      if (Math.abs(nx) < 0.0005 && Math.abs(this.spin) < 0.01) { this.angle = this.target; this.spin = 0; }
    }
    this.zoom = Math.abs(this.zoomTarget - this.zoom) < 0.001 ? this.zoomTarget : ease(this.zoom, this.zoomTarget, 9, dt);
    const changed = before[0] !== this.angle || before[1] !== this.zoom;
    if (changed || this.dirty) { this.draw(); this.dirty = false; }
    if (changed) this.#report();
    this.o.onTick?.(this.angle, now);
    if (this.visible && (changed || this.dragging || this.velocity !== 0 || this.target !== this.angle)) requestAnimationFrame(this.loop);
    else this.running = false;
  }

  #report() {
    this.o.onChange?.({ angle: this.angle, progress: this.frames.loaded / (this.frames.released ? this.count : this.frames.holdAfter), ready: Boolean(this.frames.images[0]) });
  }

  /** Destination of the frame: the whole frame fits the canvas (contain); the zoom grows it round `center`. */
  layout() {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const s = Math.min(cw / 1600, ch / 900);
    const w = 1600 * s * this.zoom;
    const h = 900 * s * this.zoom;
    const c = this.center;
    // at zoom 1 the frame is centred; zooming in moves the zoom centre towards the middle of the canvas
    const k = this.zoom > 1 ? (this.zoom - 1) / this.zoom : 0;
    const x = (cw - w) / 2 + (0.5 - c.x) * w * k;
    const y = (ch - h) / 2 + (0.5 - c.y) * h * k;
    // never show past the frame's edges while zoomed in
    return { x: this.zoom > 1 ? clamp(x, cw - w, 0) : x, y: this.zoom > 1 ? clamp(y, ch - h, 0) : y, w, h };
  }

  draw() {
    const ctx = this.ctx;
    const r = this.layout();
    ctx.globalAlpha = 1;
    ctx.fillStyle = FILL;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingQuality = 'high';
    const pos = this.position;
    const a = Math.floor(pos) % this.count;
    const b = (a + 1) % this.count;
    const f = pos - Math.floor(pos);
    const A = this.frames.images[a];
    const B = this.frames.images[b];
    if (A && B && f > 0.002) {
      ctx.drawImage(A, r.x, r.y, r.w, r.h);
      ctx.globalAlpha = f;
      ctx.drawImage(B, r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      return;
    }
    const img = this.frames.get(f < 0.5 ? a : b);
    if (img) ctx.drawImage(img, r.x, r.y, r.w, r.h);
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.idleTimer);
    this.frames.dispose();
  }
}
