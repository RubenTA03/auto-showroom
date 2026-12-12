// Home: the hero car (a turntable of the original video's frames on a 2D canvas, no WebGL) beside its name, then
// a scroll tour into the dealership (components/Dealership.jsx), its specs and a teaser of the catalogue. The
// "Despiece" button opens the exploded view of its drivetrain (a schematic built in code, despiece/schematic.js) in
// a panel: a lazy chunk, so until it is pressed nothing on this page creates a WebGL context or downloads three.js.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HERO, MODELS } from '../../../shared/catalog.js';
import { useI18n } from '../i18n/index.jsx';
import { useApp } from '../context/AppContext.jsx';
import Turntable from '../components/Turntable.jsx';
import { SpecList } from '../components/specs.jsx';
import CatalogCard from '../components/CatalogCard.jsx';
import Gallery from '../components/Gallery.jsx';
import Dealership from '../components/Dealership.jsx';
import { useTitle } from '../components/ui.jsx';

const DespieceDialog = lazy(() => import('../despiece/DespieceDialog.jsx'));
/** The way into the exploded view: the car's canvas grows a little towards the camera while the page darkens, and the
 *  panel opens while it is dark; closing it plays the same thing backwards. Milliseconds: from the tour's last stop,
 *  and the shorter one from the hero's button. No transition with prefers-reduced-motion. */
const PORTAL_MS = { tour: 520, hero: 300 };
const TEASER = ['ferrari-dino-246-gt', 'mercedes-benz-300-sl-w198', 'toyota-2000gt', 'ford-mustang-gt-289'];

export default function ShowroomPage() {
  const { t, money } = useI18n();
  const { user } = useApp();
  const model = HERO;
  useTitle(t('nav.showroom'));

  const [despiece, setDespiece] = useState(false);
  const despieceButton = useRef(null);
  const opener = useRef(null);
  const veil = useRef(null);
  const zoomed = useRef(null);
  const timer = useRef(0);
  const openDespiece = (button, kind) => {
    opener.current = button;
    const canvas = button.closest('.dealer-stage, .turntable')?.querySelector('canvas, .dealer-portal');
    if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setDespiece(true); return; }
    const ms = PORTAL_MS[kind];
    for (const el of [canvas, veil.current]) el.style.setProperty('--portal-ms', `${ms}ms`);
    canvas.classList.add('is-portal');
    veil.current.classList.add('is-on');
    zoomed.current = canvas;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDespiece(true), ms);
  };
  const closeDespiece = () => {
    setDespiece(false);
    zoomed.current?.classList.remove('is-portal');
    veil.current?.classList.remove('is-on');
    zoomed.current = null;
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const teaser = TEASER.map((id) => MODELS.find((m) => m.id === id)).filter(Boolean);

  return (
    <div className="home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">{t('showroom.eyebrow')}</p>
          <h1 id="hero-title">{t('showroom.title')}</h1>
          <p className="hero-claim">{t('showroom.claim')}</p>
          <div className="hero-actions">
            <span className="hero-price">{t('common.from', { price: money(model.basePrice) })}</span>
            <Link className="button button-primary" to={`/configure/${model.id}`}>{t('showroom.configureThis')}</Link>
          </div>
          <p className="hero-note">{t('showroom.heroNote')}</p>
          <aside className="hero-try" aria-labelledby="try-title">
            <h2 id="try-title">{t('showroom.tryTitle')}</h2>
            <p>{t('showroom.tryText')}</p>
            {!user && <Link className="try-link" to="/login">{t('showroom.tryCta')}</Link>}
          </aside>
          <a className="scroll-hint" href="#recorrido" onClick={(e) => { e.preventDefault(); document.getElementById('recorrido')?.scrollIntoView({ behavior: 'smooth' }); }}>
            <span>{t('showroom.scroll')}</span>
            <span className="scroll-arrow" aria-hidden="true" />
          </a>
        </div>
        <Turntable
          model={model}
          className="hero-stage"
          tools={(
            <button ref={despieceButton} type="button" className="stage-tool" onClick={(e) => openDespiece(e.currentTarget, 'hero')} aria-haspopup="dialog"
              aria-label={t('despiece.launchLabel')} title={t('despiece.launchLabel')}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2.5 20 7v4.2M12 2.5 4 7v4.2M12 2.5v6" /><path d="m4 14.5 8 4.6 8-4.6M12 19.1v2.4" /><path d="M4 11.2 12 15.8l8-4.6" />
              </svg>
              <span className="stage-tool-text">{t('despiece.launch')}</span>
            </button>
          )}
        />
      </section>
      <Dealership model={model} onEngine={(button) => openDespiece(button, 'tour')} />
      <div ref={veil} className="portal-veil" aria-hidden="true" />
      {despiece && (
        <Suspense fallback={null}>
          <DespieceDialog onClose={closeDespiece} returnFocus={opener} />
        </Suspense>
      )}

      <div className="home-sections">
        <section id="ficha" className="home-section" aria-labelledby="specs-title">
          <div className="section-head">
            <h2 id="specs-title">{t('showroom.specs')}</h2>
            <p className="muted">{t('showroom.specsLead')}</p>
          </div>
          <SpecList model={model} keys={['year', 'engine', 'displacement', 'power', 'torque', 'gearbox', 'drive', 'weight', 'topSpeed', 'accel', 'size', 'wheelbase']} />
          <p className="muted small spec-source">
            {t('showroom.specsSource')}: <a href={model.source.url} target="_blank" rel="noopener noreferrer">{model.source.publisher}, “{model.source.title}”</a>
          </p>
          <p className="muted small renders-note">{t('showroom.rendersNote')}</p>
        </section>

        {model.photos?.length > 0 && (
          <section className="home-section" aria-labelledby="photos-title">
            <div className="section-head">
              <h2 id="photos-title">{t('showroom.photosTitle')}</h2>
            </div>
            <Gallery model={model} className="gallery-wide" />
          </section>
        )}

        <section className="home-section" aria-labelledby="catalog-title">
          <div className="section-head section-head-row">
            <div>
              <h2 id="catalog-title">{t('showroom.catalogTitle', { count: MODELS.length - 1 })}</h2>
              <p className="muted">{t('showroom.catalogLead')}</p>
            </div>
            <Link className="button button-ghost" to="/models">{t('showroom.catalogCta')}</Link>
          </div>
          <ul className="catalog-grid">
            {teaser.map((m) => <li key={m.id}><CatalogCard model={m} /></li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
