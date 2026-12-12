// Account: who you are and a password change (asks for the current password).
import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Field, useTitle } from '../components/ui.jsx';

export default function AccountPage() {
  const { api, user } = useApp();
  const { t } = useI18n();
  useTitle(t('account.title'));
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    setDone(false);
    try {
      await api.changePassword(form);
      setForm({ currentPassword: '', newPassword: '' });
      setDone(true);
    } catch (err) {
      setError(err);
      setFields(err.details?.fields ?? {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page auth-page">
      <section className="card auth-card">
        <h1>{t('account.title')}</h1>
        <dl className="facts">
          <div><dt>{t('auth.name')}</dt><dd>{user.name}</dd></div>
          <div><dt>{t('auth.email')}</dt><dd>{user.email}</dd></div>
          <div><dt>{t('account.role')}</dt><dd>{t(`account.roles.${user.role}`)}</dd></div>
        </dl>
      </section>
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h2>{t('account.changePassword')}</h2>
        <Field id="acc-current" label={t('account.currentPassword')} type="password" autoComplete="current-password" value={form.currentPassword}
          error={fields.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required />
        <Field id="acc-new" label={t('account.newPassword')} type="password" autoComplete="new-password" value={form.newPassword}
          error={fields.newPassword} hint={t('auth.passwordHint')} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required />
        <ErrorBox error={error} />
        {done && <p className="notice notice-ok" role="status">{t('account.changed')}</p>}
        <button type="submit" className="button button-primary" disabled={busy}>{busy ? t('common.working') : t('common.save')}</button>
      </form>
    </div>
  );
}
