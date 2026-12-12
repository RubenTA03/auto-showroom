// Configurator + reservation. The price is computed in the browser with the same shared module the
// server uses, so it updates instantly; the server recomputes it anyway when the order is created.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { COLORS, DEALERSHIPS, INTERIORS, MODELS, WHEELS, colorsForModel, extrasForModel, modelById } from '../../../shared/catalog.js';
import { priceConfiguration, validateConfiguration } from '../../../shared/pricing.js';
import { haversineKm } from '../../../shared/tracking.js';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import ColorPicker from '../components/ColorPicker.jsx';
import Gallery, { paintPreviewFor } from '../components/Gallery.jsx';
import { ErrorBox, useTitle } from '../components/ui.jsx';

/** The car being configured: its real photos (same gallery and credits as the catalogue) and, beside them, the
 *  chosen paint as a large chip. Where a reviewed paint mask exists, the photo itself previews the paint
 *  (labelled as simulated); otherwise the photo keeps the photographed car's real paint and the chip says so. */
function ConfigVisual({ model, colorId, t, money }) {
  const color = COLORS.find((c) => c.id === colorId) ?? COLORS[0];
  const previewed = (model.photos ?? []).some((ph) => paintPreviewFor(model.id, ph, colorId).preview);
  const original = (model.photos ?? []).some((ph) => paintPreviewFor(model.id, ph, colorId).mask?.paint === colorId);
  return (
    <div className="config-visual-media">
      <Gallery
        model={model}
        paintId={colorId}
        className="config-gallery"
        overlay={(
          <div className="paint-chip" aria-live="polite">
            <span className="paint-chip-swatch swatch-dot" data-color={color.id} aria-hidden="true" />
            <span className="paint-chip-text">
              <strong>{t(`colors.${color.id}`)}</strong>
              <span className="small">{t(`finishes.${color.finish}`)} · {color.price ? `+${money(color.price)}` : t('common.included')}</span>
            </span>
          </div>
        )}
      />
      <p className="muted small config-paint-note">{previewed ? t('configurator.paintPreviewed') : original ? t('configurator.paintOriginal') : t('configurator.paintNotInPhoto')}</p>
    </div>
  );
}

const STORAGE_KEY = 'autoshowroom.config';

function routeKm(route) {
  let km = 0;
  for (let i = 1; i < route.length; i += 1) km += haversineKm(route[i - 1], route[i]);
  return Math.round(km);
}

function loadSaved(modelId) {
  try {
    const all = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    const r = validateConfiguration({ ...all[modelId], modelId });
    return r.ok ? r.value : null;
  } catch {
    return null;
  }
}

function save(config) {
  try {
    const all = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    all[config.modelId] = config;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* storage blocked or corrupt: the configurator still works */ }
}

function defaultsFor(model) {
  return { modelId: model.id, ...model.defaults, extras: [] };
}

export default function ConfiguratorPage() {
  const { modelId } = useParams();
  const model = modelById(modelId) ?? MODELS[0];
  const { t, money, num } = useI18n();
  const { api, user } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  useTitle(t('configurator.title', { name: model.name }));

  // ?color= comes from the paint picked on the home page; it is validated like any configuration
  // and only overrides the paint, never the rest of a saved configuration.
  const [params] = useSearchParams();
  const queryColor = params.get('color');
  const initialConfig = () => {
    const base = loadSaved(model.id) ?? defaultsFor(model);
    if (!model.colors.includes(queryColor)) return base;
    const r = validateConfiguration({ ...base, colorId: queryColor });
    return r.ok ? r.value : base;
  };

  const [config, setConfig] = useState(initialConfig);
  const [dealershipId, setDealershipId] = useState('mad');
  const [speed, setSpeed] = useState('fast');
  const [accept, setAccept] = useState(false);
  const acceptRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});
  const [done, setDone] = useState(null);

  // another model chosen (URL changed): load its saved or default configuration
  useEffect(() => {
    setConfig(initialConfig());
    setDone(null);
    setError(null);
    setFields({});
  }, [model.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (config.modelId === model.id) save(config); }, [config, model.id]);

  const extras = extrasForModel(model.id);
  const price = useMemo(() => {
    try { return priceConfiguration(config.modelId === model.id ? config : defaultsFor(model)); } catch { return null; }
  }, [config, model]);
  const distances = useMemo(() => Object.fromEntries(DEALERSHIPS.map((d) => [d.id, routeKm(d.route)])), []);

  const set = (patch) => setConfig((c) => ({ ...c, ...patch }));
  const toggleExtra = (id) => setConfig((c) => ({ ...c, extras: c.extras.includes(id) ? c.extras.filter((x) => x !== id) : [...c.extras, id] }));

  const lineLabel = (line) => {
    switch (line.kind) {
      case 'model': return `${model.name} — ${t('configurator.base')}`;
      case 'color': return `${t('configurator.color')}: ${t(`colors.${line.id}`)}`;
      case 'wheels': return `${t('configurator.wheels')}: ${t(`wheels.${line.id}`)}`;
      case 'interior': return `${t('configurator.interior')}: ${t(`interiors.${line.id}`)}`;
      default: return t(`extras.${line.id}.name`);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!accept) { setFields({ acceptSimulation: 'ACCEPT_REQUIRED' }); acceptRef.current?.focus(); return; }
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const order = await api.createOrder({ ...config, dealershipId, speed, acceptSimulation: true });
      setDone(order);
    } catch (err) {
      setError(err);
      setFields(err.details?.fields ?? {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page configurator">
      <header className="page-head">
        <p className="eyebrow">{t(`bodies.${model.body}`)} · {model.year}</p>
        <h1>{t('configurator.title', { name: model.name })}</h1>
        <p className="lead">{t('configurator.lead')}</p>
      </header>

      <div className="config-layout">
        <div className="config-visual">
          <ConfigVisual model={model} colorId={config.colorId} t={t} money={money} />
          <ColorPicker value={config.colorId} colors={colorsForModel(model.id)} onChange={(id) => set({ colorId: id })} className="config-paint" />
        </div>

        <div className="config-options">
          <label className="field option-group">
            <span className="option-legend">{t('configurator.model')}</span>
            <select value={model.id} onChange={(e) => navigate(`/configure/${e.target.value}`, { replace: true })}>
              {[...MODELS].sort((x, y) => (y.hero ? 1 : 0) - (x.hero ? 1 : 0) || x.name.localeCompare(y.name)).map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.years}) · {t('common.from', { price: money(m.basePrice) })}</option>
              ))}
            </select>
          </label>

          {/* one original wheel and interior per model today: the choice appears only when there is one to make */}
          {WHEELS.length > 1 && (
          <fieldset className="option-group">
            <legend>{t('configurator.wheels')}</legend>
            <div className="option-list">
              {WHEELS.map((w) => (
                <label key={w.id} className={`option-line${config.wheelsId === w.id ? ' selected' : ''}`}>
                  <input type="radio" name="wheels" value={w.id} checked={config.wheelsId === w.id} onChange={() => set({ wheelsId: w.id })} />
                  <span>{t(`wheels.${w.id}`)}</span>
                  <span className="option-price">{w.price ? `+${money(w.price)}` : t('common.included')}</span>
                </label>
              ))}
            </div>
          </fieldset>
          )}

          {INTERIORS.length > 1 && (
          <fieldset className="option-group">
            <legend>{t('configurator.interior')}</legend>
            <div className="option-list">
              {INTERIORS.map((i) => (
                <label key={i.id} className={`option-line${config.interiorId === i.id ? ' selected' : ''}`}>
                  <input type="radio" name="interior" value={i.id} checked={config.interiorId === i.id} onChange={() => set({ interiorId: i.id })} />
                  <span>{t(`interiors.${i.id}`)}</span>
                  <span className="option-price">{i.price ? `+${money(i.price)}` : t('common.included')}</span>
                </label>
              ))}
            </div>
          </fieldset>
          )}

          <fieldset className="option-group">
            <legend>{t('configurator.extras')}</legend>
            <div className="option-list">
              {extras.map((x) => (
                <label key={x.id} className={`option-line option-extra${config.extras.includes(x.id) ? ' selected' : ''}`}>
                  <input type="checkbox" checked={config.extras.includes(x.id)} onChange={() => toggleExtra(x.id)} />
                  <span>
                    <span className="option-name">{t(`extras.${x.id}.name`)}</span>
                    <span className="muted small block">{t(`extras.${x.id}.desc`)}</span>
                  </span>
                  <span className="option-price">+{money(x.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      <div className="config-bottom">
        <section className="card summary" aria-labelledby="summary-title">
          <h2 id="summary-title">{t('configurator.summary')}</h2>
          {price ? (
            <>
              <ul className="price-lines">
                {price.lines.map((l) => (
                  <li key={`${l.kind}-${l.id}`}>
                    <span>{lineLabel(l)}</span>
                    <span>{l.amount ? money(l.amount) : t('common.included')}</span>
                  </li>
                ))}
              </ul>
              <p className="price-total" aria-live="polite"><span>{t('common.total')}</span><strong>{money(price.total)}</strong></p>
            </>
          ) : (
            <p className="alert alert-error">{t('configurator.priceError')}</p>
          )}
          <p className="muted small">{t('configurator.priceNote')}</p>
        </section>

        <section className="card reserve" aria-labelledby="reserve-title">
          <h2 id="reserve-title">{t('reserve.title', { name: model.name })}</h2>
          <p className="notice" role="note"><strong aria-hidden="true">ⓘ </strong>{t('reserve.simulation')}</p>

          {done ? (
            <div className="done" role="status">
              <h3>{t('reserve.done')}</h3>
              <p>{t('reserve.doneText', { number: done.number })}</p>
              <Link className="button button-primary" to={`/orders/${done.id}`}>{t('reserve.track')}</Link>
            </div>
          ) : !user ? (
            <div>
              <p>{t('reserve.loginFirst')}</p>
              <div className="actions">
                <Link className="button button-primary" to="/login" state={{ from: location.pathname }}>{t('nav.login')}</Link>
                <Link className="button button-ghost" to="/register" state={{ from: location.pathname }}>{t('nav.register')}</Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <fieldset className="option-group">
                <legend>{t('reserve.dealership')}</legend>
                <p className="muted small">{t('reserve.dealershipHint')}</p>
                <div className="dealer-grid">
                  {DEALERSHIPS.map((d) => (
                    <label key={d.id} className={`option-card dealer${dealershipId === d.id ? ' selected' : ''}`}>
                      <input type="radio" name="dealership" value={d.id} checked={dealershipId === d.id} onChange={() => setDealershipId(d.id)} />
                      <span className="option-name">{d.city}</span>
                      <span className="small">{d.name}</span>
                      <span className="muted small">{t('reserve.distance', { km: num(distances[d.id]) })}</span>
                    </label>
                  ))}
                </div>
                {fields.dealershipId && <small className="field-error">{t(`errors.fields.${fields.dealershipId}`)}</small>}
              </fieldset>

              <fieldset className="option-group">
                <legend>{t('reserve.speed')}</legend>
                <div className="option-list">
                  {['fast', 'slow'].map((s) => (
                    <label key={s} className={`option-line${speed === s ? ' selected' : ''}`}>
                      <input type="radio" name="speed" value={s} checked={speed === s} onChange={() => setSpeed(s)} />
                      <span>{t(s === 'fast' ? 'reserve.speedFast' : 'reserve.speedSlow')}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className={`check${fields.acceptSimulation ? ' field-invalid' : ''}`}>
                <input ref={acceptRef} type="checkbox" checked={accept} onChange={(e) => { setAccept(e.target.checked); if (e.target.checked) setFields((f) => ({ ...f, acceptSimulation: undefined })); }} aria-invalid={fields.acceptSimulation ? 'true' : undefined} aria-describedby={fields.acceptSimulation ? 'accept-error' : undefined} />
                <span>{t('reserve.accept')}</span>
              </label>
              {fields.acceptSimulation && <small id="accept-error" className="field-error" role="alert">{t('errors.fields.ACCEPT_REQUIRED')}</small>}

              <ErrorBox error={error} />
              <button type="submit" className="button button-primary button-wide" disabled={busy}>
                {busy ? t('common.working') : `${t('reserve.confirm')} · ${price ? money(price.total) : ''}`}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
