// One order: timeline, live map, distance left and ETA (demo time), cancel, configuration and history.
// The tracking endpoint is polled every 2 s; the full order is reloaded when the status changes.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { dealershipById, modelById } from '../../../shared/catalog.js';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Loading, StatusBadge, usePolling, useTitle } from '../components/ui.jsx';
import { Progress } from './OrdersPage.jsx';

const TrackingMap = lazy(() => import('../components/TrackingMap.jsx'));

export default function OrderPage() {
  const { id } = useParams();
  const { api, isAdmin } = useApp();
  const { t, money, num, dateTime } = useI18n();
  const [order, setOrder] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [message, setMessage] = useState('');
  const lastStatus = useRef(null);
  useTitle(order ? t('order.title', { number: order.number }) : t('orders.title'));

  const loadOrder = useCallback(async () => {
    try {
      const o = await api.getOrder(id);
      setOrder(o);
      setTracking(o.tracking);
      lastStatus.current = `${o.status}/${o.tracking.held}`;
      setError(null);
    } catch (err) {
      if (err.status === 404 || err.code === 'NOT_FOUND') setMissing(true);
      else setError(err);
    }
  }, [api, id]);

  useEffect(() => { setOrder(null); setMissing(false); loadOrder(); }, [loadOrder]);

  const poll = useCallback(async () => {
    const r = await api.tracking(id);
    setTracking(r.tracking);
    if (`${r.status}/${r.tracking.held}` !== lastStatus.current) await loadOrder();
  }, [api, id, loadOrder]);
  const live = Boolean(order) && !['delivered', 'cancelled'].includes(tracking?.status);
  usePolling(poll, 2000, live);

  const cancel = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const o = await api.cancelOrder(order.id);
      setOrder(o);
      setTracking(o.tracking);
      lastStatus.current = `${o.status}/${o.tracking.held}`;
      await loadOrder();
      setMessage(t('order.cancelled'));
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  if (missing) {
    return (
      <div className="page-message">
        <h1>{t('errors.notFoundTitle')}</h1>
        <p className="muted">{t('order.notFound')}</p>
        <Link className="button button-primary" to="/orders">{t('order.back')}</Link>
      </div>
    );
  }
  if (error && !order) return <div className="page"><ErrorBox error={error} onRetry={loadOrder} /></div>;
  if (!order || !tracking) return <Loading />;

  const model = modelById(order.modelId);
  const dealer = dealershipById(order.dealershipId);
  const seconds = Math.round(tracking.msPerSimHour / 100) / 10;
  const finished = ['delivered', 'cancelled'].includes(tracking.status);
  let eta;
  if (tracking.status === 'cancelled') eta = t('order.etaCancelled');
  else if (tracking.status === 'delivered') eta = t('order.etaDone');
  else if (tracking.held) eta = t('order.etaHeld');
  else eta = `${dateTime(tracking.etaAt)} (${t('order.inHours', { hours: num(Math.ceil(tracking.simHoursLeft)) })})`;

  const lineLabel = (l) => {
    if (l.kind === 'model') return model?.name;
    if (l.kind === 'color') return t(`colors.${l.id}`);
    if (l.kind === 'wheels') return t(`wheels.${l.id}`);
    if (l.kind === 'interior') return t(`interiors.${l.id}`);
    return t(`extras.${l.id}.name`);
  };

  return (
    <div className="page order-page">
      <Link className="back-link" to={isAdmin ? '/admin' : '/orders'}>← {isAdmin ? t('admin.title') : t('order.back')}</Link>
      <header className="page-head page-head-row">
        <div>
          <p className="eyebrow">{model?.name} · {t(`colors.${order.config.colorId}`)}</p>
          <h1>{t('order.title', { number: order.number })}</h1>
          {isAdmin && order.owner && <p className="muted">{t('order.owner')}: {order.owner.name} ({order.owner.email})</p>}
        </div>
        <StatusBadge status={tracking.status} held={tracking.held} />
      </header>

      {tracking.held && <p className="notice" role="status">{t('order.held')}</p>}
      {message && <p className="notice notice-ok" role="status">{message}</p>}
      <ErrorBox error={error} />

      <div className="order-layout">
        <section className="card tracking-card" aria-labelledby="tracking-title">
          <h2 id="tracking-title">{t('order.tracking')}</h2>
          <Suspense fallback={<div className="map map-loading"><Loading /></div>}>
            <TrackingMap tracking={tracking} label={t('order.mapLabel', { city: dealer?.city ?? '' })} />
          </Suspense>
          <Progress value={tracking.progress} label={t('order.distanceLeft')} />
          <dl className="facts">
            <div><dt>{t('order.distanceLeft')}</dt><dd>{t('order.distanceLeftValue', { left: num(tracking.distanceLeftKm), total: num(tracking.distanceKm) })}</dd></div>
            <div><dt>{t('order.eta')}</dt><dd>{eta}</dd></div>
            <div><dt>{t('order.dealership')}</dt><dd>{dealer?.name}</dd></div>
          </dl>
          <p className="muted small"><span aria-hidden="true">⏱ </span>{t('order.demoTime', { seconds: num(seconds) })}{live && ` · ${t('order.updated')}`}</p>
        </section>

        <section className="card" aria-labelledby="timeline-title">
          <h2 id="timeline-title">{t('order.timeline')}</h2>
          <ol className="timeline">
            {tracking.timeline.map((step, i) => {
              const current = !finished && i === tracking.phaseIndex;
              const state = step.reached && !current ? 'done' : current ? 'current' : 'todo';
              return (
                <li key={step.status} className={`step step-${state}${tracking.cancelled && !step.reached ? ' step-off' : ''}`} aria-current={current ? 'step' : undefined}>
                  <span className="step-dot" aria-hidden="true" />
                  <span className="step-name">{t(`status.${step.status}`)}</span>
                  {step.at && <span className="muted small">{step.expected ? `${t('order.expected')} ` : ''}{dateTime(step.at)}</span>}
                </li>
              );
            })}
            {tracking.cancelled && (
              <li className="step step-cancelled"><span className="step-dot" aria-hidden="true" /><span className="step-name">{t('status.cancelled')}</span><span className="muted small">{dateTime(order.cancelledAt)}</span></li>
            )}
          </ol>

          {order.actions?.cancel && (
            <div className="cancel-box">
              {asking ? (
                <div className="confirm" role="group" aria-label={t('order.cancel')}>
                  <p>{t('order.cancelConfirm', { number: order.number })}</p>
                  <div className="actions">
                    <button type="button" className="button button-danger" onClick={cancel} disabled={busy}>{busy ? t('common.working') : t('order.cancel')}</button>
                    <button type="button" className="button button-ghost" onClick={() => setAsking(false)}>{t('common.back')}</button>
                  </div>
                </div>
              ) : (
                <button type="button" className="button button-ghost" onClick={() => setAsking(true)}>{t('order.cancel')}</button>
              )}
            </div>
          )}
          {!order.actions?.cancel && !finished && <p className="muted small">{t('order.cancelTooLate')}</p>}
          <ErrorBox error={actionError} />
        </section>
      </div>

      <div className="order-layout">
        <section className="card" aria-labelledby="price-title">
          <h2 id="price-title">{t('order.price')}</h2>
          <ul className="price-lines">
            {order.price.map((l) => (
              <li key={`${l.kind}-${l.id}`}><span>{lineLabel(l)}</span><span>{l.amount ? money(l.amount) : t('common.included')}</span></li>
            ))}
          </ul>
          <p className="price-total"><span>{t('common.total')}</span><strong>{money(order.total)}</strong></p>
        </section>

        <section className="card" aria-labelledby="events-title">
          <h2 id="events-title">{t('order.events')}</h2>
          <ul className="events">
            {(order.events ?? []).slice().reverse().map((e) => (
              <li key={e.id}>
                <span className="muted small">{dateTime(e.at)}</span>
                <span>{t(`events.${e.type}`)} {e.actorRole && e.type !== 'created' ? <span className="muted">{t(`events.by.${e.actorRole}`)}</span> : null}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
