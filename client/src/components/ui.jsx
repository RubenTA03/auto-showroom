// Small shared UI pieces.
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';

export function Loading({ label }) {
  const { t } = useI18n();
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label ?? t('app.loading')}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  const { t, errorText } = useI18n();
  if (!error) return null;
  return (
    <div className="alert alert-error" role="alert">
      <span>{errorText(error)}</span>
      {onRetry && <button type="button" className="button button-small" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  );
}

export function StatusBadge({ status, held }) {
  const { t } = useI18n();
  return (
    <span className={`badge badge-${status}${held ? ' badge-held' : ''}`}>
      {t(`status.${status}`)}{held ? ' · ⏸' : ''}
    </span>
  );
}

/** Text field with label, hint and translated error. */
export function Field({ id, label, error, hint, ...props }) {
  const { fieldError } = useI18n();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? 'true' : undefined} aria-describedby={describedBy} {...props} />
      {hint && <small id={`${id}-hint`} className="muted">{hint}</small>}
      {error && <small id={`${id}-error`} className="field-error">{fieldError(error)}</small>}
    </div>
  );
}

/** Runs `fn` every `ms` while the tab is visible (and once immediately). */
export function usePolling(fn, ms, enabled = true) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      if (!document.hidden) {
        try { await saved.current(); } catch { /* the page shows its own error */ }
      }
      if (!stopped) timer = setTimeout(tick, ms);
    };
    timer = setTimeout(tick, ms);
    const onVisible = () => { if (!document.hidden) { clearTimeout(timer); tick(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms, enabled]);
}

/** prefers-reduced-motion as a live boolean. */
export function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Sets document.title for the page. */
export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Altamar Motors` : 'Altamar Motors';
  }, [title]);
}
