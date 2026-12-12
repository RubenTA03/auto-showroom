import { Component, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { connect } from './api/index.js';
import { AppProvider } from './context/AppContext.jsx';
import { I18nProvider, useI18n } from './i18n/index.jsx';
import App from './App.jsx';
import './styles.css';

/** Picks the data store (real API or browser demo), restores the session, then shows the app. */
function Boot() {
  const { t } = useI18n();
  const [ready, setReady] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const api = await connect();
        const user = await api.me();
        setReady({ api, user });
      } catch {
        setFailed(true);
      }
    })();
  }, []);

  if (failed) {
    return (
      <div className="boot" role="alert">
        <p>{t('errors.generic')}</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>{t('common.retry')}</button>
      </div>
    );
  }
  if (!ready) {
    return <div className="boot" role="status"><span className="spinner" aria-hidden="true" /><span>{t('app.loading')}</span></div>;
  }
  return (
    <AppProvider api={ready.api} initialUser={ready.user}>
      <App />
    </AppProvider>
  );
}

// A page chunk can go missing when the site is redeployed while a tab is still open
// (the old file names no longer exist). Reload once to pick up the new build.
const RELOAD_KEY = 'altamar:chunk-reload';
function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 15000) return false; // already tried: do not loop
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* storage blocked: still worth one reload */ }
  window.location.reload();
  return true;
}
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnce()) event.preventDefault();
});

/** Last line of defence: a render error shows a retry message instead of a blank page. */
class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <CrashMessage />;
  }
}
function CrashMessage() {
  const { t } = useI18n();
  return (
    <div className="boot" role="alert">
      <p>{t('errors.generic')}</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>{t('common.retry')}</button>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <I18nProvider>
      <ErrorBoundary><Boot /></ErrorBoundary>
    </I18nProvider>
  </StrictMode>,
);
