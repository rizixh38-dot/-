import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LanguageCode } from '@/src/types/database';
import { TranslationKey, translations } from './translations';

interface I18nContextValue {
  lang: LanguageCode;
  isRTL: boolean;
  setLanguage: (code: LanguageCode) => void;
  t: (key: TranslationKey) => string;
}

const STORAGE_KEY = 'iiwy_language';

const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLanguage(): LanguageCode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en' || saved === 'fr') return saved;
  } catch {
    // ignore storage errors
  }
  return 'ar';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<LanguageCode>(getInitialLanguage);
  const isRTL = lang === 'ar';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang, isRTL]);

  const setLanguage = useCallback((code: LanguageCode) => {
    setLang(code);
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      return translations[lang][key] ?? translations.ar[key] ?? key;
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({ lang, isRTL, setLanguage, t }),
    [lang, isRTL, setLanguage, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
