import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Schriften lokal ausgeliefert (kein Google-Server)
import '@fontsource/lexend/400.css'
import '@fontsource/lexend/500.css'
import '@fontsource/lexend/700.css'
import '@fontsource/lexend/800.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import '../styles/global.css'
import { reloadOnce } from '../app/reload'
import { KruemelApp } from './app/KruemelApp'
import { createSupabaseKruemelBackend } from './supabaseBackend'

window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnce()) event.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <KruemelApp backend={createSupabaseKruemelBackend()} />
  </StrictMode>,
)
