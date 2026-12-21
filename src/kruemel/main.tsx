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
import { movedTarget } from './moved'
import { createSupabaseKruemelBackend } from './supabaseBackend'

window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnce()) event.preventDefault()
})

// Krümel ist umgezogen (alte Karten zeigen noch auf …/kruemel.html neben Quizel)
const moved = movedTarget(import.meta.env.VITE_KRUEMEL_URL, location)
if (moved) {
  location.replace(moved)
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <KruemelApp backend={createSupabaseKruemelBackend()} />
    </StrictMode>,
  )
}
