// Dealer (admin) view: every order, filter by status, pause / resume / advance / cancel.
// The buttons shown come from `order.actions`, which the server computes; the server checks again on every call.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { STATUSES } from '../../../shared/tracking.js';
import { dealershipById, modelById } from '../../../shared/catalog.js';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Loading, StatusBadge, usePolling, useTitle } from '../components/ui.jsx';

const SORTS = ['newest', 'oldest', 'price_desc', 'price_asc'];
const FILTERS = ['', 'open', ...STATUSES, 'cancelled'];

export default function AdminPage() {
  const { api } = useApp();
  const { t, money, dateTime } = useI18n();
  useTitle(t('admin.title'));
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      setItems(await api.adminOrders({ sort, status: status || undefined }));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [api, sort, status]);
  useEffect(() => { load(); }, [load]);
  usePolling(load, 4000);

  const act = async (order, action) => {
    setBusy(`${order.id}:${action}`);
    setError(null);
    setMessage('');
    try {
      if (action === 'cancel') await api.cancelOrder(order.id);
      else await api.adminAction(order.id, action);
      setMessage(t('admin.done', { number: order.number }));
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('admin.title')}</h1>
        <p className="lead">{t('admin.lead')}</p>
      </header>
      <div className="filters">
        <div className="field field-inline">
          <label htmlFor="admin-status">{t('admin.filter')}</label>
          <select id="admin-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {FILTERS.map((f) => <option key={f || 'all'} value={f}>{f === '' ? t('admin.all') : f === 'open' ? t('admin.open') : t(`status.${f}`)}</option>)}
          </select>
        </div>
        <div className="field field-inline">
          <label htmlFor="admin-sort">{t('orders.sort')}</label>
          <select id="admin-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((s) => <option key={s} value={s}>{t(`orders.sorts.${s}`)}</option>)}
          </select>
        </div>
        {items && <p className="muted small" aria-live="polite">{t('admin.count', { count: items.length })}</p>}
      </div>
      {message && <p className="notice notice-ok" role="status">{message}</p>}
      <ErrorBox error={error} onRetry={load} />
      {items === null && !error && <Loading />}
      {items && items.length === 0 && <p className="empty card">{t('admin.empty')}</p>}
      {items && items.length > 0 && (
        <ul className="order-list admin-list">
          {items.map((o) => (
            <li key={o.id} className="card order-card">
              <div className="order-card-head">
                <div>
                  <p className="eyebrow">{o.number}</p>
                  <h2>{modelById(o.modelId)?.name} <span className="muted">· {dealershipById(o.dealershipId)?.city}</span></h2>
                  <p className="small">{t('admin.customer')}: {o.owner?.name} <span className="muted">({o.owner?.email})</span></p>
                </div>
                <StatusBadge status={o.status} held={o.tracking.held} />
              </div>
              <p className="muted small">{dateTime(o.createdAt)} · {money(o.total)}</p>
              <div className="actions" role="group" aria-label={`${t('admin.actions')} ${o.number}`}>
                <Link className="button button-ghost button-small" to={`/orders/${o.id}`}>{t('orders.open')}</Link>
                {o.actions.hold && <button type="button" className="button button-small" disabled={Boolean(busy)} onClick={() => act(o, 'hold')}>{t('admin.hold')}</button>}
                {o.actions.resume && <button type="button" className="button button-small" disabled={Boolean(busy)} onClick={() => act(o, 'resume')}>{t('admin.resume')}</button>}
                {o.actions.advance && <button type="button" className="button button-small button-primary" disabled={Boolean(busy)} onClick={() => act(o, 'advance')}>{t('admin.advance')}</button>}
                {o.actions.cancel && <button type="button" className="button button-small button-danger" disabled={Boolean(busy)} onClick={() => act(o, 'cancel')}>{t('order.cancel')}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
