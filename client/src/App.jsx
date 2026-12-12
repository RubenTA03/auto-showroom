// Routes. HashRouter (#/path) so the static build works on any static host without server rewrites.
// Every page is its own chunk; the map is a separate chunk loaded only when shown.
import { lazy, Suspense } from 'react';
import { HashRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './context/AppContext.jsx';
import { useI18n } from './i18n/index.jsx';
import Layout from './components/Layout.jsx';
import { Loading, useTitle } from './components/ui.jsx';

const ShowroomPage = lazy(() => import('./pages/ShowroomPage.jsx'));
const ModelsPage = lazy(() => import('./pages/ModelsPage.jsx'));
const ConfiguratorPage = lazy(() => import('./pages/ConfiguratorPage.jsx'));
const OrdersPage = lazy(() => import('./pages/OrdersPage.jsx'));
const OrderPage = lazy(() => import('./pages/OrderPage.jsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const AccountPage = lazy(() => import('./pages/AccountPage.jsx'));
const DespiecePage = lazy(() => import('./pages/DespiecePage.jsx'));

/** Client-side guard: not logged in -> login page (and back afterwards). The server checks again on every call. */
function RequireAuth({ children }) {
  const { user } = useApp();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function RequireAdmin({ children }) {
  const { user, isAdmin } = useApp();
  const { t } = useI18n();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) {
    return (
      <div className="page-message">
        <h1>{t('errors.forbiddenTitle')}</h1>
        <p className="muted">{t('errors.forbiddenText')}</p>
        <Link className="button button-primary" to="/">{t('errors.goHome')}</Link>
      </div>
    );
  }
  return children;
}

function GuestOnly({ children }) {
  const { user, isAdmin } = useApp();
  const location = useLocation();
  // After login or sign-up: back to where the visitor came from, or to their main page.
  return user ? <Navigate to={location.state?.from ?? (isAdmin ? '/admin' : '/orders')} replace /> : children;
}

function NotFound() {
  const { t } = useI18n();
  useTitle(t('errors.notFoundTitle'));
  return (
    <div className="page-message">
      <h1>{t('errors.notFoundTitle')}</h1>
      <p className="muted">{t('errors.notFoundText')}</p>
      <Link className="button button-primary" to="/">{t('errors.goHome')}</Link>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Suspense fallback={<Loading />}><ShowroomPage /></Suspense>} />
          <Route path="models" element={<Suspense fallback={<Loading />}><ModelsPage /></Suspense>} />
          <Route path="despiece" element={<Suspense fallback={<Loading />}><DespiecePage /></Suspense>} />
          <Route path="configure/:modelId?" element={<Suspense fallback={<Loading />}><ConfiguratorPage /></Suspense>} />
          <Route path="orders" element={<RequireAuth><Suspense fallback={<Loading />}><OrdersPage /></Suspense></RequireAuth>} />
          <Route path="orders/:id" element={<RequireAuth><Suspense fallback={<Loading />}><OrderPage /></Suspense></RequireAuth>} />
          <Route path="admin" element={<RequireAdmin><Suspense fallback={<Loading />}><AdminPage /></Suspense></RequireAdmin>} />
          <Route path="account" element={<RequireAuth><Suspense fallback={<Loading />}><AccountPage /></Suspense></RequireAuth>} />
          <Route path="login" element={<GuestOnly><Suspense fallback={<Loading />}><LoginPage /></Suspense></GuestOnly>} />
          <Route path="register" element={<GuestOnly><Suspense fallback={<Loading />}><RegisterPage /></Suspense></GuestOnly>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
