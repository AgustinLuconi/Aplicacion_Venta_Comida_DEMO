import { createContext, useContext, useState, useMemo, useCallback, type ReactNode } from 'react';
import { translations, type LangCode } from '../i18n/translations';

const LANG_MAP: Record<string, LangCode> = {
  'Español': 'es',
  'English': 'en',
  'Português': 'pt',
  'es': 'es',
  'en': 'en',
  'pt': 'pt',
};

interface LanguageContextType {
  lang: string;
  t: (key: string) => string;
  setLang: (lang: string) => void;
}

const LanguageContext = createContext<LanguageContextType>({
  lang: 'Español',
  t: (k) => k,
  setLang: () => {},
});

export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<string>(() => {
    return localStorage.getItem('language-preference') || 'Español';
  });

  const setLang = useCallback((newLang: string) => {
    setLangState(newLang);
    localStorage.setItem('language-preference', newLang);
  }, []);

  // Re-create t only when the language changes, not on every render
  const t = useCallback((key: string): string => {
    const code = LANG_MAP[lang] || 'es';
    const dict = translations[code] ?? translations['es'];
    return dict[key] ?? key;
  }, [lang]);

  // Stable context object — only changes when lang actually changes
  const value = useMemo(() => ({ lang, t, setLang }), [lang, t, setLang]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
