import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerServiceWorker } from './registerServiceWorker'
import { LanguageProvider } from './i18n/LanguageContext'
import { restoreQueryCache, startQueryCachePersistence } from './lib/queryPersist'

registerServiceWorker()

void restoreQueryCache().finally(() => {
  startQueryCachePersistence()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </StrictMode>,
  )
})
