// "Recorrido": the section under the hero, a walk into the dealership driven by the page's own scroll. A tall
// track with a pinned (sticky) stage: the showroom's doors slide open, the façade grows past the camera, and the
// camera walks along the showroom past two catalogue cars to the XL Sport, whose panel opens onto its engine.
//
// - Nothing fake is shown as real: the building is an illustration made of HTML and CSS (no images), the cars are
//   real photos (catalogue photos with their credits, and a frame of the XL Sport's video), and the engine is the
//   site's illustrative schematic, labelled as such.
// - Native scroll, no scroll-jacking: a passive listener, one requestAnimationFrame per scroll frame, and only
//   transform and opacity change. The mapping (progress -> scene, texts, counters) is in spin/tour.js.
// - prefers-reduced-motion: the same content as a plain list, with the doors already open and no movement.
import { useEffect, useMemo, useRef, useState } from 'react';
import { MODELS } from '../../../shared/catalog.js';
import { DEALER_STOPS, dealerScene, dealerAmbient, stopWeight, textOffset, currentStop, countAt, progressOf, scrollForStop } from '../spin/tour.js';
import { useI18n } from '../i18n/index.jsx';

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const N = DEALER_STOPS.length;
/** The two catalogue cars passed on the way (their first photo; both are real photos with their credits). */
const CARS = { car1: 'mercedes-benz-300-sl-w198', car2: 'jaguar-e-type-series-1-3-8' };

/** The figures of each stop: the catalogue's for the two classics, Volkswagen's for the XL Sport (HERO.specs). */
function figuresFor(id, model) {
  if (id === 'xl') {
    const s = model.specs;
    return [
      { key: 'cc', value: s.displacementCc, unit: 'cm³' }, { key: 'ps', value: s.powerPs, unit: 'PS' },
      { key: 'weight', value: s.weightKg, unit: 'kg' }, { key: 'top', value: s.topSpeedKmh, unit: 'km/h' },
      { key: 'accel', value: s.accel0100, decimals: 1, unit: 's' }, { key: 'rpm', value: s.maxRpm, unit: 'rpm' },
    ];
  }
  const car = CARS[id] && MODELS.find((m) => m.id === CARS[id]);
  if (!car) return [];
  return [
    car.specs.displacementCc && { key: 'cc', value: car.specs.displacementCc, unit: 'cm³' },
    car.specs.powerPs && { key: 'ps', value: car.specs.powerPs, unit: 'PS' },
  ].filter(Boolean);
}

export default function Dealership({ model, onEngine }) {
  const { locale } = useI18n();
  const reduced = useMemo(prefersReducedMotion, []);
  const fmt = useMemo(() => {
    const cache = new Map();
    return (v, d = 0) => {
      if (!cache.has(d)) cache.set(d, new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }));
      return cache.get(d).format(v);
    };
  }, [locale]);
  const cars = useMemo(() => Object.fromEntries(Object.entries(CARS).map(([k, id]) => [k, MODELS.find((m) => m.id === id)])), []);
  const stops = DEALER_STOPS.map((id) => ({ id, car: cars[id], figures: figuresFor(id, model) }));
  return reduced
    ? <DealerStatic model={model} stops={stops} fmt={fmt} onEngine={onEngine} />
    : <DealerLive model={model} stops={stops} fmt={fmt} onEngine={onEngine} />;
}

/** One stop's text: eyebrow, title, a line, the figures (counting up with the scroll unless `still`). */
function StopText({ stop, index, fmt, onEngine, still = false, onFocus }) {
  const { t } = useI18n();
  const title = stop.car ? stop.car.name : t(`dealer.${stop.id}.title`);
  const eyebrow = stop.car ? `${t(`dealer.${stop.id}.eyebrow`)} · ${stop.car.years}` : t(`dealer.${stop.id}.eyebrow`);
  return (
    <div className="dealer-text" onFocus={onFocus}>
      <p className="eyebrow">{t('dealer.step', { n: index + 1, total: N })} · {eyebrow}</p>
      <h3>{title}</h3>
      <p className="dealer-line">{t(`dealer.${stop.id}.text`)}</p>
      {stop.figures.length > 0 && (
        <dl className="dealer-figures">
          {stop.figures.map((f) => {
            const final = fmt(f.value, f.decimals);
            return (
              <div key={f.key}>
                <dt>{t(`dealer.fig.${f.key}`)}</dt>
                <dd>
                  {/* the final figure sizes the box (no layout shift while counting); the live one is drawn over it */}
                  <span className="dealer-count">
                    <span className={still ? undefined : 'dealer-count-size'} aria-hidden="true">{final}</span>
                    {!still && <span className="dealer-count-live" aria-hidden="true" data-value={f.value} data-decimals={f.decimals ?? 0} data-stop={index}>{final}</span>}
                    <span className="sr-only">{final}</span>
                  </span>
                  <span className="dealer-unit"> {f.unit}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {stop.id === 'engine' && (
        <button type="button" className="button button-primary dealer-engine" aria-haspopup="dialog" onClick={(e) => onEngine?.(e.currentTarget)}>
          {t('dealer.open')}
        </button>
      )}
    </div>
  );
}

/** The credit under a photo: author, licence and the original file on Wikimedia Commons. */
function PhotoCredit({ author, license, licenseUrl, sourceUrl, edited }) {
  const { t } = useI18n();
  const out = { target: '_blank', rel: 'noopener noreferrer' };
  return (
    <p className="dealer-credit">
      {t('dealer.photo')}: <a href={sourceUrl} {...out}>{author}</a>, {licenseUrl ? <a href={licenseUrl} {...out}>{license}</a> : license}
      {' '}(<a href={sourceUrl} {...out}>{t('dealer.original')}</a>){edited ? `, ${edited}` : ''}
    </p>
  );
}

/** The façade: an illustration built from boxes and gradients (styles.css, .facade-*). `--doors` (0..1) slides
 *  the two glass leaves into the wall, `--sweep` (0..1) moves a band of light across the glass. */
function Facade({ innerRef, doorsRef, sweepRef }) {
  const { t } = useI18n();
  return (
    <div ref={innerRef} className="dealer-facade" aria-hidden="true">
      <div className="facade-box">
        <div className="facade-sky"><span className="facade-sun" /><span className="facade-cloud c1" /><span className="facade-cloud c2" /></div>
        <div className="facade-building">
          <div className="facade-fascia">
            <span className="facade-lamp l1" /><span className="facade-lamp l2" /><span className="facade-lamp l3" /><span className="facade-lamp l4" />
            <span className="facade-sign">{t('dealer.scene.sign')}</span>
          </div>
          <div className="facade-window w-left"><span className="facade-glow" /></div>
          <div className="facade-window w-right"><span className="facade-glow" /></div>
          <div className="facade-transom"><span>12</span></div>
          <div className="facade-doorway">
            <div ref={doorsRef} className="facade-doors">
              <div className="facade-leaf leaf-left">
                <span className="facade-handle" />
                <span className="facade-hanger"><span>{t('dealer.scene.open')}</span></span>
              </div>
              <div className="facade-leaf leaf-right"><span className="facade-handle" /></div>
            </div>
          </div>
          <span className="facade-plaque">{t('dealer.scene.plaque')}</span>
          <span ref={sweepRef} className="facade-sweep" />
        </div>
        <div className="facade-street">
          <span className="facade-mat" />
          <span className="facade-planter p-left"><span /></span>
          <span className="facade-planter p-right"><span /></span>
        </div>
      </div>
    </div>
  );
}

/** A catalogue car on its lightbox panel, with its reflection on the floor and the credit under it. */
function CarPanel({ car }) {
  const { t } = useI18n();
  const base = import.meta.env.BASE_URL;
  const photo = car.photos[0];
  const ar = photo.width / photo.height;
  return (
    <figure className="dealer-panel" style={{ '--ar': ar.toFixed(4) }}>
      <div className="dealer-lightbox">
        <img src={`${base}${photo.src}`} alt={`${car.name} (${t(`catalog.views.${photo.view}`)})`} width={photo.width} height={photo.height} loading="lazy" decoding="async" />
      </div>
      <div className="dealer-reflection" aria-hidden="true"><img src={`${base}${photo.src}`} alt="" width={photo.width} height={photo.height} loading="lazy" decoding="async" /></div>
      <figcaption><PhotoCredit {...photo} /></figcaption>
    </figure>
  );
}

/** The XL Sport: a frame of its video on a bigger panel. Its two halves slide apart (`--open`, 0..1) onto the
 *  engine schematic behind it, which is labelled as an illustration. */
function XlPanel({ model, halvesRef, portalRef }) {
  const { t } = useI18n();
  const base = import.meta.env.BASE_URL;
  const frame = `${base}${model.spin.path}/orig/000.webp`;
  const c = model.spin.credit;
  return (
    <figure className="dealer-panel dealer-panel-xl" style={{ '--ar': (16 / 9).toFixed(4) }}>
      <div className="dealer-lightbox">
        <div ref={portalRef} className="dealer-portal">
          <img src={`${base}models/xl-sport-drivetrain.webp`} alt={t('dealer.alt.poster')} width="1600" height="1000" loading="lazy" decoding="async" />
          <span className="dealer-illustrative">{t('dealer.illustrative')}</span>
        </div>
        <div ref={halvesRef} className="dealer-halves">
          <img className="half-left" src={frame} alt={t('dealer.alt.xl')} width="1600" height="900" loading="lazy" decoding="async" />
          <img className="half-right" src={frame} alt="" aria-hidden="true" width="1600" height="900" loading="lazy" decoding="async" />
        </div>
      </div>
      <div className="dealer-reflection" aria-hidden="true"><img src={frame} alt="" width="1600" height="900" loading="lazy" decoding="async" /></div>
      <figcaption><PhotoCredit author={c.author} license={c.license} licenseUrl={c.licenseUrl} sourceUrl={c.sourceUrl} edited={t('spin.creditEdited')} /></figcaption>
    </figure>
  );
}

/** The inside of the showroom: back wall (slow), the bays with the cars (camera speed), lamps (fast). */
function Hall({ model, cars, innerRef, wallRef, baysRef, lampsRef, halvesRef, portalRef }) {
  const { t } = useI18n();
  return (
    <div ref={innerRef} className="dealer-hall">
      <div ref={wallRef} className="hall-wall" aria-hidden="true">
        <span className="hall-logo">{t('dealer.scene.sign')}</span>
        <span className="hall-word w-classics">{t('dealer.scene.classics')}</span>
        <span className="hall-word w-proto">{t('dealer.scene.proto')}</span>
      </div>
      <div className="hall-floor" aria-hidden="true" />
      <span className="hall-spot" aria-hidden="true" />
      <div ref={baysRef} className="hall-bays">
        <div className="hall-bay bay-reception" aria-hidden="true">
          <div className="hall-desk"><span className="hall-desk-sign">{t('dealer.scene.reception')}</span><span className="hall-bell" /><span className="hall-vase" /></div>
          <span className="hall-plant" />
        </div>
        <div className="hall-bay"><CarPanel car={cars.car1} /></div>
        <div className="hall-bay"><CarPanel car={cars.car2} /></div>
        <div className="hall-bay"><XlPanel model={model} halvesRef={halvesRef} portalRef={portalRef} /></div>
      </div>
      <div ref={lampsRef} className="hall-lamps" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => <span key={i} className="hall-lamp" />)}
      </div>
    </div>
  );
}

function DealerLive({ model, stops, fmt, onEngine }) {
  const { t } = useI18n();
  const trackRef = useRef(null);
  const stageRef = useRef(null);
  const refs = {
    facade: useRef(null), doors: useRef(null), sweep: useRef(null), hall: useRef(null), wall: useRef(null),
    bays: useRef(null), lamps: useRef(null), halves: useRef(null), portal: useRef(null), fill: useRef(null),
  };
  const textRefs = useRef([]);
  const [current, setCurrent] = useState(0);
  const cars = { car1: stops[2].car, car2: stops[3].car };

  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    const counters = [...track.querySelectorAll('.dealer-count-live')].map((el) => ({
      el, value: +el.dataset.value, decimals: +el.dataset.decimals, stop: +el.dataset.stop, shown: null,
    }));
    let raf = 0;
    let inView = false;
    let lastStop = -1;
    const set = (ref, prop, value) => { if (ref.current) ref.current.style.setProperty(prop, value); };
    const frame = () => {
      raf = 0;
      const r = track.getBoundingClientRect();
      const vh = stage.clientHeight || window.innerHeight;
      const p = progressOf(-r.top, 0, r.height, vh);
      const s = dealerScene(p);
      set(refs.doors, '--doors', s.doors.toFixed(4));
      set(refs.sweep, '--sweep', s.sweep.toFixed(4));
      const f = refs.facade.current;
      if (f) {
        f.style.transform = `scale(${s.facadeScale.toFixed(4)})`;
        f.style.opacity = s.facadeOpacity.toFixed(3);
        f.style.visibility = s.facadeOpacity < 0.005 ? 'hidden' : 'visible';
      }
      // around each stop the hall dollies in a touch and the small things move (sway: 0 on the stop itself)
      const a = dealerAmbient(p);
      stage.style.setProperty('--sway', a.sway.toFixed(4));
      stage.style.setProperty('--drift', a.drift.toFixed(4));
      set(refs.hall, 'transform', `scale(${(s.hallScale * (1 + 0.012 * a.sway)).toFixed(4)})`);
      // the layers move at different speeds (percentages of their own width, see styles.css)
      set(refs.wall, 'transform', `translate3d(${(-s.cam * (35 / 2.2)).toFixed(3)}%, 0, 0)`);
      set(refs.bays, 'transform', `translate3d(${(-s.cam * 25).toFixed(3)}%, 0, 0)`);
      set(refs.lamps, 'transform', `translate3d(${(-s.cam * 20 * 1.25).toFixed(3)}%, 0, 0)`);
      set(refs.halves, '--open', s.engine.toFixed(4));
      for (let i = 0; i < N; i++) {
        const el = textRefs.current[i];
        if (!el) continue;
        const w = stopWeight(p, i, N);
        el.style.opacity = String(w);
        el.style.transform = `translate3d(0, ${textOffset(p, i, N).toFixed(1)}px, 0)`;
        el.style.visibility = w < 0.01 ? 'hidden' : 'visible';
      }
      for (const c of counters) {
        const v = countAt(p, c.stop, N, c.value, c.decimals);
        if (v !== c.shown) { c.shown = v; c.el.textContent = fmt(v, c.decimals); }
      }
      set(refs.fill, 'transform', `scaleX(${p.toFixed(4)})`);
      const cur = currentStop(p, N);
      if (cur !== lastStop) { lastStop = cur; setCurrent(cur); }
    };
    const request = () => { if (inView && !raf) raf = requestAnimationFrame(frame); };
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request, { passive: true });
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; request(); }, { rootMargin: '200px 0px' });
    io.observe(track);
    frame();
    return () => {
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', request);
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fmt]);

  // the rail: each stop is a button that scrolls the page (native, smooth) to it
  const go = (i) => {
    const track = trackRef.current;
    const top = track.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: scrollForStop(i, N, top, track.offsetHeight, stageRef.current.clientHeight), behavior: 'smooth' });
  };

  return (
    <section id="recorrido" className="dealer" aria-labelledby="dealer-title">
      <div ref={trackRef} className="dealer-track">
        <div ref={stageRef} className="dealer-stage">
          <Hall model={model} cars={cars} innerRef={refs.hall} wallRef={refs.wall} baysRef={refs.bays} lampsRef={refs.lamps} halvesRef={refs.halves} portalRef={refs.portal} />
          <Facade innerRef={refs.facade} doorsRef={refs.doors} sweepRef={refs.sweep} />
          <div className="dealer-copy">
            <h2 id="dealer-title" className="dealer-title">{t('dealer.title')}</h2>
            <div className="dealer-texts">
              {stops.map((s, i) => (
                <div key={s.id} ref={(el) => { textRefs.current[i] = el; }} className="dealer-stop">
                  <StopText stop={s} index={i} fmt={fmt} onEngine={onEngine} onFocus={() => { if (current !== i) go(i); }} />
                </div>
              ))}
            </div>
            <nav className="dealer-rail" aria-label={t('dealer.rail')}>
              <span className="dealer-rail-line" aria-hidden="true"><span ref={refs.fill} className="dealer-rail-fill" /></span>
              <ol>
                {stops.map((s, i) => (
                  <li key={s.id}>
                    <button type="button" className="dealer-rail-stop" aria-current={current === i ? 'step' : undefined} onClick={() => go(i)}>
                      <span className="dealer-rail-dot" aria-hidden="true" />
                      <span className="dealer-rail-label">{t(`dealer.${s.id}.short`)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </div>
        </div>
      </div>
    </section>
  );
}

/** prefers-reduced-motion: the façade with its doors open, then each stop with its picture, one under another. */
function DealerStatic({ model, stops, fmt, onEngine }) {
  const { t } = useI18n();
  const base = import.meta.env.BASE_URL;
  const visual = (s) => {
    if (s.id === 'street') return <div className="dealer-static-facade"><Facade /></div>;
    if (s.car) return <CarPanel car={s.car} />;
    if (s.id === 'xl') {
      return (
        <figure className="dealer-static-photo">
          <img src={`${base}${model.spin.path}/orig/000.webp`} alt={t('dealer.alt.xl')} width="1600" height="900" loading="lazy" decoding="async" />
          <figcaption><PhotoCredit {...model.spin.credit} edited={t('spin.creditEdited')} /></figcaption>
        </figure>
      );
    }
    if (s.id === 'engine') {
      return (
        <figure className="dealer-static-photo dealer-portal">
          <img src={`${base}models/xl-sport-drivetrain.webp`} alt={t('dealer.alt.poster')} width="1600" height="1000" loading="lazy" decoding="async" />
          <span className="dealer-illustrative">{t('dealer.illustrative')}</span>
        </figure>
      );
    }
    return null;
  };
  const shown = stops.filter((s) => s.id !== 'doors');
  return (
    <section id="recorrido" className="dealer dealer-static" aria-labelledby="dealer-title">
      <h2 id="dealer-title" className="dealer-title">{t('dealer.title')}</h2>
      <ol className="dealer-static-list">
        {shown.map((s) => (
          <li key={s.id} className="dealer-static-stop dealer-stage">
            <div className="dealer-static-visual">{visual(s)}</div>
            <StopText stop={s} index={stops.indexOf(s)} fmt={fmt} onEngine={onEngine} still />
          </li>
        ))}
      </ol>
    </section>
  );
}
