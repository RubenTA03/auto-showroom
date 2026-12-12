// Login. The demo accounts can be filled in with one click (they only exist in this demo).
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Field, useTitle } from '../components/ui.jsx';

const DEMO = [
  { email: 'lucia@altamar.example', password: 'Demo1234', role: 'demoCustomer' },
  { email: 'admin@altamar.example', password: 'Admin1234', role: 'demoAdmin' },
];

export default function LoginPage() {
  const { api, setUser } = useApp();
  const { t } = useI18n();
  const location = useLocation();
  useTitle(t('auth.loginTitle'));
  const [form, setForm] = useState({ email: '', password: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const user = await api.login(form);
      setUser(user); // GuestOnly (App.jsx) then redirects to state.from or the main page
    } catch (err) {
      setError(err);
      setFields(err.details?.fields ?? {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page auth-page">
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1>{t('auth.loginTitle')}</h1>
        <Field id="login-email" label={t('auth.email')} type="email" autoComplete="username" value={form.email} error={fields.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <Field id="login-password" label={t('auth.password')} type="password" autoComplete="current-password" value={form.password} error={fields.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <ErrorBox error={error} />
        <button type="submit" className="button button-primary button-wide" disabled={busy}>{busy ? t('common.working') : t('auth.submitLogin')}</button>
        <p className="muted small">{t('auth.noAccount')} <Link to="/register" state={location.state}>{t('nav.register')}</Link></p>
      </form>
      <aside className="card demo-accounts" aria-labelledby="demo-title">
        <h2 id="demo-title">{t('auth.demoAccounts')}</h2>
        <ul>
          {DEMO.map((d) => (
            <li key={d.email}>
              <span><strong>{t(`auth.${d.role}`)}</strong><br /><code>{d.email}</code> · <code>{d.password}</code></span>
              <button type="button" className="button button-ghost button-small" onClick={() => setForm({ email: d.email, password: d.password })}>
                {t('auth.useDemo')}<span className="sr-only"> ({d.email})</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
