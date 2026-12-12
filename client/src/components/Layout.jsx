// App shell: header (brand, navigation, language, user), demo banner, page outlet and footer.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { HERO } from '../../../shared/catalog.js';
import { SpinCredit } from './Turntable.jsx';

// Credits in the footer: the hero's turntable frames (also next to the viewer) and the source of its figures. The
// photo credits go with each photo; the exploded view is a schematic drawn in code, with nothing third-party in it.

/** Original dealership mark: a coupé silhouette on a steering-wheel ring, plus the wordmark (no real brand shapes). */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#151a21" stroke="var(--gold)" strokeWidth="2" />
      <path d="M7 24.5h3.2a3.3 3.3 0 0 1 6.4 0h6.8a3.3 3.3 0 0 1 6.4 0H33v-2.6c0-1.2-.8-2-2-2.3l-4.6-1.1-4.1-3.6c-.7-.6-1.5-.9-2.4-.9h-5.2c-1 0-1.9.4-2.6 1.1L9.4 19.9 7.8 20.6c-.5.3-.8.8-.8 1.3z" fill="var(--gold)" />
      <circle cx="13.4" cy="25" r="2.2" fill="var(--gold)" />
      <circle cx="26.6" cy="25" r="2.2" fill="var(--gold)" />
      <path d="M14.2 18.6l2.3-2.5c.3-.3.7-.5 1.1-.5h2.8l2.9 3z" fill="#151a21" />
    </svg>
  );
}

function LanguageToggle() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="segmented" role="group" aria-label={t('app.language')}>
      {['es', 'en'].map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} lang={l}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

function DemoBanner() {
  const { demo, api } = useApp();
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!demo) return null;
  const reset = async () => {
    await api.resetDemo();
    window.location.reload();
  };
  return (
    <div className="demo-banner" role="note">
      <span>{t('app.demoBanner')}</span>
      {asking ? (
        <span className="demo-confirm">
          <span>{t('app.demoResetConfirm')}</span>
          <button type="button" className="link-button" onClick={reset}>{t('common.yes')}</button>
          <button type="button" className="link-button" onClick={() => setAsking(false)}>{t('common.no')}</button>
        </span>
      ) : (
        <button type="button" className="link-button" onClick={() => setAsking(true)}>{t('app.demoReset')}</button>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, isAdmin, logout } = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const mastRef = useRef(null);
  const home = location.pathname === '/';

  // the header floats over the pages (blurred, see-through over the home turntable): its height goes to
  // --header-h so the other pages start below it
  useEffect(() => {
    const el = mastRef.current;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  const doLogout = async () => {
    await logout();
    navigate('/');
  };

  const link = (to, key, end = false) => (
    <li>
      <NavLink to={to} end={end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>{t(`nav.${key}`)}</NavLink>
    </li>
  );

  return (
    <div className={`shell${home ? ' shell-home' : ''}`}>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{t('app.skip')}</a>
      <div className="masthead" ref={mastRef}>
      <header className="topbar">
        <Link to="/" className="brand"><Logo /><span>Altamar <em>Motors</em></span></Link>
        <button type="button" className="icon-button menu-button" aria-expanded={menuOpen} aria-controls="main-nav" onClick={() => setMenuOpen((o) => !o)}>
          <span aria-hidden="true">☰</span><span className="sr-only">{t('nav.menu')}</span>
        </button>
        <nav id="main-nav" className={`main-nav${menuOpen ? ' open' : ''}`} aria-label={t('nav.main')}>
          <ul>
            {link('/', 'showroom', true)}
            {link('/models', 'models')}
            {link('/configure', 'configure')}
            {user && link('/orders', 'orders')}
            {isAdmin && link('/admin', 'admin')}
          </ul>
          <div className="nav-side">
            <LanguageToggle />
            {user ? (
              <>
                <NavLink to="/account" className="user-chip" title={t('nav.account')}>
                  <span className="avatar" aria-hidden="true">{user.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
                  <span className="user-name">{user.name}</span>
                </NavLink>
                <button type="button" className="button button-ghost button-small" onClick={doLogout}>{t('nav.logout')}</button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="button button-ghost button-small">{t('nav.login')}</NavLink>
                <NavLink to="/register" className="button button-primary button-small">{t('nav.register')}</NavLink>
              </>
            )}
          </div>
        </nav>
      </header>
      <DemoBanner />
      </div>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="footer">
        <a href="../">{t('app.footer')}</a>
        <p className="muted small footer-disclaimer">{t('app.disclaimer')}</p>
        <p className="muted small footer-credits">
          {t('app.specsSource')}: <a href={HERO.source.url} target="_blank" rel="noopener noreferrer">{HERO.source.publisher}, “{HERO.source.title}”</a>
        </p>
        <SpinCredit credit={HERO.spin.credit} className="muted small footer-credits" />
        <span className="muted small">Leaflet · © OpenStreetMap contributors</span>
      </footer>
    </div>
  );
}
