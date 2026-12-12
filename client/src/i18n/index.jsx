// Tiny translation system: a context with the current language and a t('section.key', { vars }) function.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './en.js';
import es from './es.js';

export const DICTIONARIES = { en, es };
const STORAGE_KEY = 'autoshowroom.lang';
const I18nContext = createContext(null);

function lookup(dict, key) {
  return key.split('.').reduce((node, part) => (node && typeof node === 'object' && Object.hasOwn(node, part) ? node[part] : undefined), dict);
}

export function translate(lang, key, vars = {}) {
  let text = lookup(DICTIONARIES[lang], key) ?? lookup(en, key);
  if (typeof text !== 'string') return key;
  for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value));
  return text;
}

function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && DICTIONARIES[saved]) return saved;
  } catch { /* storage blocked */ }
  return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((next) => {
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage blocked */ }
    setLangState(next);
  }, []);
  const value = useMemo(() => {
    const t = (key, vars) => translate(lang, key, vars);
    const locale = lang === 'es' ? 'es-ES' : 'en-GB';
    const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
    const number = new Intl.NumberFormat(locale);
    const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return {
      lang,
      setLang,
      t,
      locale,
      money: (n) => money.format(n),
      num: (n) => number.format(n),
      dateTime: (iso) => (iso ? dateTime.format(new Date(iso)) : ''),
      time: (iso) => (iso ? time.format(new Date(iso)) : ''),
      fieldError: (code) => (code ? translate(lang, `errors.fields.${code}`) : ''),
      /** Message for any error thrown by the api module. */
      errorText: (err) => {
        if (!err) return '';
        if (err.code === 'NETWORK') return t('errors.network');
        if (err.code === 'RATE_LIMITED') {
          return t('errors.codes.RATE_LIMITED', { minutes: Math.max(1, Math.ceil((err.details?.retryAfterSeconds ?? 60) / 60)) });
        }
        if (err.code === 'ORDER_LIMIT') return t('errors.codes.ORDER_LIMIT', { limit: err.details?.limit ?? 3 });
        const known = lookup(DICTIONARIES[lang], `errors.codes.${err.code}`);
        return known ? t(`errors.codes.${err.code}`) : t('errors.generic');
      },
    };
  }, [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
