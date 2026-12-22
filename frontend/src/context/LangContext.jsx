import { createContext, useContext, useState } from 'react';

const LangContext = createContext({ lang: 'en', setLang: () => {} });

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('ml_lang') || 'en'; } catch { return 'en'; }
  });

  const toggle = () => {
    const next = lang === 'en' ? 'ta' : 'en';
    setLang(next);
    try { localStorage.setItem('ml_lang', next); } catch {}
  };

  return (
    <LangContext.Provider value={{ lang, toggle }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
