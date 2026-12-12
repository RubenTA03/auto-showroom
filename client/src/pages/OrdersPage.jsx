// "My orders": the customer's orders with live status. Polls every 5 s (only while the tab is visible).
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dealershipById, modelById } from '../../../shared/catalog.js';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Loading, StatusBadge, usePolling, useTitle } from '../components/ui.jsx';

const SORTS = ['newest', 'oldest', 'price_desc', 'price_asc'];

export function Progress({ value, label }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <span className="progress-bar" style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function OrdersPage() {
  const { api } = useApp();
  const { t, money, dateTime } = useI18n();
  useTitle(t('orders.title'));
  const [sort, setSort] = useState('newest');
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.myOrders({ sort }));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [api, sort]);

  useEffect(() => { load(); }, [load]);
  usePolling(load, 5000);

  return (
    <div className="page">
      <header className="page-head page-head-row">
        <div>
          <h1>{t('orders.title')}</h1>
          <p className="muted small">{t('orders.limit', { limit: 3 })}</p>
        </div>
        <div className="field field-inline">
          <label htmlFor="orders-sort">{t('orders.sort')}</label>
          <select id="orders-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((s) => <option key={s} value={s}>{t(`orders.sorts.${s}`)}</option>)}
          </select>
        </div>
      </header>

      <ErrorBox error={error} onRetry={load} />
      {items === null && !error && <Loading />}
      {items && items.length === 0 && (
        <div className="empty card">
          <p>{t('orders.empty')}</p>
          <Link className="button button-primary" to="/configure">{t('orders.emptyAction')}</Link>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className="order-list">
          {items.map((o) => {
            const model = modelById(o.modelId);
            const dealer = dealershipById(o.dealershipId);
            return (
              <li key={o.id} className="card order-card">
                <div className="order-card-head">
                  <div>
                    <p className="eyebrow">{t('orders.number')} {o.number}</p>
                    <h2>{model?.name ?? o.modelId} <span className="muted">· {t(`colors.${o.config.colorId}`)}</span></h2>
                  </div>
                  <StatusBadge status={o.status} held={o.tracking.held} />
                </div>
                <Progress value={o.tracking.progress} label={t('order.timeline')} />
                <dl className="facts">
                  <div><dt>{t('order.dealership')}</dt><dd>{dealer?.city}</dd></div>
                  <div><dt>{t('common.total')}</dt><dd>{money(o.total)}</dd></div>
                  <div><dt>{t('orders.eta')}</dt><dd>{o.status === 'cancelled' ? t('order.etaCancelled') : o.status === 'delivered' ? t('order.etaDone') : o.tracking.held ? t('order.etaHeld') : dateTime(o.tracking.etaAt)}</dd></div>
                </dl>
                <p className="muted small">{t('orders.placed', { date: dateTime(o.createdAt) })}</p>
                <Link className="button button-ghost button-small" to={`/orders/${o.id}`}>{t('orders.open')} <span className="sr-only">{o.number}</span></Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
