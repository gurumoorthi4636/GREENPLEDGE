import { createContext, useContext, useState } from 'react'
import strings from '../i18n'

const LangContext = createContext(null)

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('mv_lang') || 'en')
  const toggle = () => {
    const next = lang === 'en' ? 'ta' : 'en'
    setLang(next)
    localStorage.setItem('mv_lang', next)
  }
  const t = (key) => strings[lang]?.[key] ?? strings.en[key] ?? key
  return (
    <LangContext.Provider value={{ lang, toggle, t }}>
      {children}
    </LangContext.Provider>
  )
}

export const useLang = () => useContext(LangContext)
