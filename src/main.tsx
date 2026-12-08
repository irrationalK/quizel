import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Schriften lokal ausgeliefert (kein Google-Server)
import '@fontsource/lexend/400.css'
import '@fontsource/lexend/500.css'
import '@fontsource/lexend/700.css'
import '@fontsource/lexend/800.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import './styles/global.css'
import { App } from './app/App'
import { handleAuthRedirect } from './lib/auth'

// Rückleitungen von Supabase Auth zuerst verarbeiten, dann den Router starten.
void handleAuthRedirect().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
