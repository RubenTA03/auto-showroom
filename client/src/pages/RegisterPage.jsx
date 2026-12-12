// Sign-up. New accounts are always customers (the server ignores any "role" sent by the browser).
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Field, useTitle } from '../components/ui.jsx';

export default function RegisterPage() {
  const { api, setUser } = useApp();
  const { t } = useI18n();
  const location = useLocation();
  useTitle(t('auth.registerTitle'));
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const user = await api.register(form);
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
        <h1>{t('auth.registerTitle')}</h1>
        <Field id="reg-name" label={t('auth.name')} autoComplete="name" value={form.name} error={fields.name} onChange={set('name')} required maxLength={60} />
        <Field id="reg-email" label={t('auth.email')} type="email" autoComplete="email" value={form.email} error={fields.email} onChange={set('email')} required />
        <Field id="reg-password" label={t('auth.password')} type="password" autoComplete="new-password" value={form.password} error={fields.password}
          hint={t('auth.passwordHint')} onChange={set('password')} required />
        <ErrorBox error={error} />
        <button type="submit" className="button button-primary button-wide" disabled={busy}>{busy ? t('common.working') : t('auth.submitRegister')}</button>
        <p className="muted small">{t('auth.haveAccount')} <Link to="/login" state={location.state}>{t('nav.login')}</Link></p>
      </form>
    </div>
  );
}
