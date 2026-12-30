import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { LANGUAGES, type LanguageCode, type LanguageOption } from './languages'

const STORAGE_KEY = 'factory_manager:language'

type Vars = Record<string, string | number | null | undefined>

type TranslationsModule = typeof import('./translations')

type LanguageContextValue = {
  language: LanguageCode
  setLanguage: (code: LanguageCode) => void
  t: (key: string, vars?: Vars) => string
  languages: readonly LanguageOption[]
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

let translationsModule: TranslationsModule | null = null
let translationsPromise: Promise<TranslationsModule> | null = null

// Load the locale dictionary only when a non-English language is used.
function loadTranslations(): Promise<TranslationsModule> {
  if (translationsModule) return Promise.resolve(translationsModule)
  if (!translationsPromise) {
    translationsPromise = import('./translations')
      .then((mod) => {
        translationsModule = mod
        return mod
      })
      .catch((err) => {
        translationsPromise = null
        throw err
      })
  }
  return translationsPromise
}

function interpolate(text: string, vars?: Vars): string {
  if (!vars || typeof text !== 'string') return text
  let out = text
  Object.keys(vars).forEach((name) => {
    out = out.replace(new RegExp(`\\{${name}\\}`, 'g'), String(vars[name] ?? ''))
  })
  return out
}

function readStoredLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && LANGUAGES.some((lang) => lang.code === saved)) {
      return saved as LanguageCode
    }
  } catch {
    // ignore storage errors
  }
  return 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(readStoredLanguage)
  const [translationsReady, setTranslationsReady] = useState<boolean>(
    () => readStoredLanguage() === 'en',
  )

  useEffect(() => {
    let cancelled = false
    if (language === 'en' || translationsModule) {
      if (!translationsReady) setTranslationsReady(true)
      return () => {
        cancelled = true
      }
    }
    loadTranslations()
      .then(() => {
        if (!cancelled) setTranslationsReady(true)
      })
      .catch(() => {
        if (!cancelled) setTranslationsReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [language, translationsReady])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, language)
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = language
  }, [language])

  const setLanguage = useCallback((code: LanguageCode) => {
    if (!LANGUAGES.some((lang) => lang.code === code)) return
    if (code === 'en' || translationsModule) {
      setLanguageState(code)
      return
    }
    loadTranslations()
      .then(() => setLanguageState(code))
      .catch((err) => { console.warn("[LanguageContext]", err?.message || err) })
  }, [])

  const t = useCallback(
    (key: string, vars?: Vars) => {
      if (!key) return ''
      if (language === 'en' || !translationsModule) {
        return interpolate(key, vars)
      }
      return translationsModule.translate(language, key, vars)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, translationsReady],
  )

  const value = useMemo<LanguageContextValue>(
    () => ({ language, setLanguage, t, languages: LANGUAGES }),
    [language, setLanguage, t],
  )

  if (!translationsReady) {
    return (
      <div
        className="flex h-svh w-full items-center justify-center bg-background"
        aria-busy="true"
      />
    )
  }

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  )
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}

/** Shorthand hook used by components: const { t } = useTranslation(); */
export function useTranslation() {
  return useLanguage()
}
