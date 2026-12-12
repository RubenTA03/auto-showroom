// The hero car's turntable (see spin/turntable.js): a 2D canvas of photographic frames inside a 16:9 "screen"
// with the frames' own shape, so the whole frame is always visible, plus a zoom control. No WebGL and no three.js:
// the frames are the original video, untouched apart from the resize (assets-src/video/vw-xl-sport/pipeline).
import { useEffect, useRef, useState } from 'react';
import { Turntable as Engine, keyDegrees } from '../spin/turntable.js';
import { useI18n } from '../i18n/index.jsx';

const ZOOM_STEPS = [1, 1.25, 1.5, 1.8];
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The source of the frames, next to the viewer (CC BY-SA asks for it): author, licence, Commons page, and what
 *  was done to them (only resized). */
export function SpinCredit({ credit: c, className = 'turntable-credit' }) {
  const { t } = useI18n();
  const out = { target: '_blank', rel: 'noopener noreferrer' };
  return (
    <p className={className}>
      {t('spin.credit')}: <a href={c.sourceUrl} {...out}>{c.author}</a>, <a href={c.licenseUrl} {...out}>{c.license}</a>
      {' '}(<a href={c.sourceUrl} {...out}>Wikimedia Commons</a>), {t('spin.creditEdited')}
    </p>
  );
}

export default function Turntable({ model, tools = null, className = '' }) {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [zoom, setZoom] = useState(0);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [angle, setAngle] = useState(0);
  const [hinted, setHinted] = useState(false);
  const spin = model.spin;

  useEffect(() => {
    const canvas = canvasRef.current;
    const base = import.meta.env.BASE_URL;
    let lastPct = -1;
    let lastDeg = -1;
    const digits = String(spin.frames - 1).length;
    const engine = new Engine(canvas, {
      frames: spin.frames,
      center: spin.center,
      reducedMotion: prefersReducedMotion(),
      urlFor: (k) => `${base}${spin.path}/orig/${String(k).padStart(digits, '0')}.webp`,
      onInteract: () => setHinted(true),
      onError: () => setError(true),
      onChange: (s) => {
        const pct = Math.round(s.progress * 100);
        if (pct !== lastPct) { lastPct = pct; setProgress(pct); }
        if (s.ready) setReady(true);
        const deg = ((Math.round(s.angle) % 360) + 360) % 360;
        if (deg !== lastDeg) { lastDeg = deg; setAngle(deg); }
      },
    });
    engineRef.current = engine;
    if (typeof window !== 'undefined') window.__turntable = engine; // read by the measuring scripts (CDP)
    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => engine.setVisible(e.isIntersecting));
    io.observe(canvas);
    return () => { ro.disconnect(); io.disconnect(); engine.dispose(); engineRef.current = null; };
  }, [spin]);

  const setZoomStep = (i) => {
    const step = Math.max(0, Math.min(ZOOM_STEPS.length - 1, i));
    setZoom(step);
    engineRef.current?.setZoom(ZOOM_STEPS[step]);
  };

  // rotation: pointer drag (horizontal; vertical swipes still scroll the page) and the arrow keys
  const drag = useRef(null);
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, t: performance.now(), id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    engineRef.current?.grab();
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const now = performance.now();
    engineRef.current?.drag(e.clientX - d.x, (now - d.t) / 1000);
    d.x = e.clientX;
    d.t = now;
  };
  const onPointerUp = (e) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    drag.current = null;
    engineRef.current?.release();
  };
  const onKeyDown = (e) => {
    const turn = keyDegrees(e.key, e.shiftKey);
    if (turn !== null) engineRef.current?.nudge(turn);
    else if (e.key === '+' || e.key === '=') setZoomStep(zoom + 1);
    else if (e.key === '-') setZoomStep(zoom - 1);
    else return;
    e.preventDefault();
  };

  return (
    <figure className={`turntable ${className}`.trim()} aria-label={model.name} data-progress={progress}>
      <div className="turntable-screen">
        <canvas
          ref={canvasRef}
          className="turntable-canvas"
          tabIndex={0}
          role="slider"
          aria-label={t('spin.label', { name: model.name })}
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={angle}
          aria-valuetext={t('spin.value', { deg: angle })}
          onPointerEnter={() => engineRef.current?.prefetch()}
          onFocus={() => engineRef.current?.prefetch()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        />
        {ready && !error && (
          <p className={`turntable-hint${hinted ? ' is-gone' : ''}`} aria-hidden="true">{t('spin.hint')}</p>
        )}
        <div className="stage-tools">
          {tools}
          <div className="zoom-control" role="group" aria-label={t('spin.zoom')}>
            <button type="button" className="zoom-button" onClick={() => setZoomStep(zoom + 1)} disabled={zoom === ZOOM_STEPS.length - 1} aria-label={t('spin.zoomIn')}>+</button>
            <ol className="zoom-steps" aria-label={t('spin.zoomLevel', { n: zoom + 1, total: ZOOM_STEPS.length })}>
              {ZOOM_STEPS.map((z, i) => <li key={z} className={i <= zoom ? 'on' : ''} aria-hidden="true" />)}
            </ol>
            <button type="button" className="zoom-button" onClick={() => setZoomStep(zoom - 1)} disabled={zoom === 0} aria-label={t('spin.zoomOut')}>−</button>
          </div>
        </div>
        {(!ready || progress < 100) && !error && (
          <p className="turntable-status" role="status">{ready ? t('spin.loading', { pct: progress }) : t('app.loading')}</p>
        )}
        {error && <p className="turntable-status turntable-error" role="alert">{t('spin.error')}</p>}
      </div>
      {spin.credit && <figcaption><SpinCredit credit={spin.credit} /></figcaption>}
    </figure>
  );
}
