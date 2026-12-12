// The catalogue: real classic cars as data (shared/classics.js), with search, filters (country, era, body)
// and sorting. A card shows its photo gallery when the car has photos, a typographic block when it has none.
// Prices and stock are fictional; only well documented figures are shown.
import { useMemo, useRef, useState } from 'react';
import { MODELS } from '../../../shared/catalog.js';
import { useI18n } from '../i18n/index.jsx';
import CatalogCard from '../components/CatalogCard.jsx';
import { useTitle } from '../components/ui.jsx';
import { useReveal } from '../components/useReveal.js';

const startYear = (m) => Number.parseInt(m.years, 10);
// eNN = the 19NNs; a car from this century (only the hero) gets the full decade, e2010
const eraOf = (m) => (startYear(m) >= 2000 ? `e${Math.floor(startYear(m) / 10) * 10}` : `e${Math.floor(startYear(m) / 10) % 10}0`);
const eraYear = (key) => { const n = Number(key.slice(1)); return n < 100 ? 1900 + n : n; };
// sort key in PS; 1 hp = 1.014 PS
const power = (m) => m.specs?.powerPs ?? (m.specs?.powerKw ? Math.round(m.specs.powerKw * 1.36) : m.specs?.powerHp ? Math.round(m.specs.powerHp * 1.014) : -1);
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const unique = (list) => [...new Set(list)];

const SORTS = {
  make: (a, b) => a.make.localeCompare(b.make) || a.model.localeCompare(b.model),
  year: (a, b) => startYear(a) - startYear(b) || a.make.localeCompare(b.make),
  price_asc: (a, b) => a.basePrice - b.basePrice,
  price_desc: (a, b) => b.basePrice - a.basePrice,
  power: (a, b) => power(b) - power(a),
};
const EMPTY = { q: '', country: '', era: '', body: '', sort: 'make' };

export default function ModelsPage() {
  const { t, num } = useI18n();
  useTitle(t('nav.models'));
  const [f, setF] = useState(EMPTY);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const options = useMemo(() => ({
    country: unique(MODELS.map((m) => m.country)).sort((a, b) => t(`catalog.countries.${a}`).localeCompare(t(`catalog.countries.${b}`))),
    era: unique(MODELS.map(eraOf)).sort((a, b) => eraYear(a) - eraYear(b)),
    body: unique(MODELS.map((m) => m.body)).sort((a, b) => t(`bodies.${a}`).localeCompare(t(`bodies.${b}`))),
  }), [t]);

  const list = useMemo(() => {
    const q = fold(f.q.trim());
    return MODELS
      .filter((m) => !q || fold(`${m.make} ${m.model} ${m.years}`).includes(q))
      .filter((m) => !f.country || m.country === f.country)
      .filter((m) => !f.era || eraOf(m) === f.era)
      .filter((m) => !f.body || m.body === f.body)
      .sort(SORTS[f.sort]);
  }, [f]);
  const filtered = f.q || f.country || f.era || f.body;
  const gridRef = useRef(null);
  useReveal(gridRef, list);

  const select = (key, labelFor) => (
    <label className="field catalog-filter">
      <span>{t(`catalog.${key}`)}</span>
      <select value={f[key]} onChange={set(key)}>
        <option value="">{t('catalog.all')}</option>
        {options[key].map((v) => <option key={v} value={v}>{labelFor(v)}</option>)}
      </select>
    </label>
  );

  return (
    <div className="page catalog-page">
      <header className="page-head">
        <p className="eyebrow">{t('catalog.eyebrow')}</p>
        <h1>{t('catalog.title')}</h1>
        <p className="lead">{t('catalog.lead')}</p>
      </header>

      <form className="catalog-filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="field catalog-search">
          <span>{t('catalog.search')}</span>
          <input type="search" value={f.q} onChange={set('q')} placeholder={t('catalog.searchPlaceholder')} autoComplete="off" />
        </label>
        {select('country', (v) => t(`catalog.countries.${v}`))}
        {select('era', (v) => t(`catalog.eras.${v}`))}
        {select('body', (v) => t(`bodies.${v}`))}
        <label className="field catalog-filter">
          <span>{t('catalog.sort')}</span>
          <select value={f.sort} onChange={set('sort')}>
            {Object.keys(SORTS).map((k) => <option key={k} value={k}>{t(`catalog.sorts.${k}`)}</option>)}
          </select>
        </label>
      </form>

      <div className="catalog-meta">
        <p aria-live="polite">{t('catalog.count', { count: num(list.length) })}</p>
        {filtered && <button type="button" className="link-button" onClick={() => setF((s) => ({ ...EMPTY, sort: s.sort }))}>{t('catalog.clear')}</button>}
      </div>

      {list.length ? (
        <ul className="catalog-grid" ref={gridRef}>
          {list.map((m) => <li key={m.id}><CatalogCard model={m} /></li>)}
        </ul>
      ) : (
        <p className="empty">{t('catalog.empty')}</p>
      )}
    </div>
  );
}
