// A card of the catalogue. A car with photos (`model.photos`, shape in shared/catalog.js) shows the first one in
// the media slot, and that slot opens the whole gallery in a modal dialog; a car without photos keeps the
// typographic block (country and year). The rest of the card is the same either way.
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.jsx';
import { engineText, powerText } from './specs.jsx';
import Gallery from './Gallery.jsx';

function PhotoMedia({ model: m }) {
  const { t } = useI18n();
  const dialog = useRef(null);
  const first = m.photos[0];
  const base = import.meta.env.BASE_URL;
  return (
    <>
      <button type="button" className="catalog-media catalog-media-photo" onClick={() => dialog.current?.showModal()}>
        <img
          src={`${base}${first.card}`}
          srcSet={`${base}${first.thumb} 360w, ${base}${first.card} 720w`}
          sizes="(max-width: 700px) 100vw, 360px"
          alt={`${m.name} · ${t(`gallery.views.${first.view}`)}`} width="720" height="405" loading="lazy" decoding="async"
        />
        <span className="catalog-photos-badge">{m.photos.length > 1 ? t('gallery.open', { count: m.photos.length }) : t('gallery.openOne')}</span>
      </button>
      <dialog ref={dialog} className="gallery-dialog" aria-label={t('gallery.label', { name: m.name })} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="gallery-dialog-head">
          <h2 className="small-title">{m.name}</h2>
          <button type="button" className="button button-small button-ghost" onClick={() => dialog.current?.close()}>{t(m.photos.length > 1 ? 'gallery.close' : 'gallery.closeOne')}</button>
        </div>
        <Gallery model={m} />
      </dialog>
    </>
  );
}

export default function CatalogCard({ model: m }) {
  const { t, money, num } = useI18n();
  const facts = [
    engineText(m, t),
    m.specs?.displacementCc && t('specs.displacementValue', { cc: num(m.specs.displacementCc) }),
    powerText(m, t, num),
  ].filter(Boolean);
  return (
    <article className="catalog-card" data-country={m.country}>
      {m.photos?.length
        ? <PhotoMedia model={m} />
        : (
          <div className="catalog-media catalog-media-type">
            <span className="catalog-country" aria-hidden="true">{m.country}</span>
            {/* an original, generic coupé outline (no real car's shape), drawn in one hairline */}
            <svg className="catalog-outline" viewBox="0 0 240 80" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 58c0-7 3-11 12-13l34-6c14-11 30-19 56-19 24 0 40 8 56 19l40 5c14 2 26 6 26 14" />
              <path d="M8 58h22m40 0h96m40 0h26" />
              <path d="M64 39c12-9 26-14 46-14 18 0 32 5 44 14z" />
              <path d="M110 25v14" />
              <circle cx="50" cy="58" r="13" /><circle cx="50" cy="58" r="5" />
              <circle cx="186" cy="58" r="13" /><circle cx="186" cy="58" r="5" />
              <path d="M14 72h212" opacity="0.4" />
            </svg>
            <span className="catalog-year" aria-hidden="true">{m.years.slice(0, 4)}</span>
            <span className="catalog-nophoto">{t('catalog.noPhoto')}</span>
          </div>
        )}
      <div className="catalog-body">
        <p className="catalog-make">{m.make}</p>
        <h3 className="catalog-model">{m.model}</h3>
        <p className="muted small">{m.years} · {t(`bodies.${m.body}`)} · {t(`catalog.countries.${m.country}`)}</p>
        {facts.length > 0 && <p className="catalog-facts small">{facts.join(' · ')}</p>}
        {m.hero && <p className="catalog-flag small">{t('catalog.hero')}</p>}
        <div className="catalog-foot">
          <span className="price">{money(m.basePrice)}</span>
          <Link className="button button-small" to={`/configure/${m.id}`} aria-label={`${t('catalog.configure')}: ${m.name}`}>{t('catalog.configure')}</Link>
        </div>
      </div>
    </article>
  );
}
