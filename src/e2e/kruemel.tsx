/**
 * Testseite für den Lernkrümel-Durchlauf (tests/e2e/kruemel.e2e.ts), nur im Entwicklungsserver:
 * Lehrkraft-Übersicht und zwei Kinder nebeneinander, alles über den LocalKruemelServer.
 */
import '@fontsource/lexend/400.css'
import '@fontsource/lexend/700.css'
import '@fontsource/lexend/800.css'
import '@fontsource/jetbrains-mono/500.css'
import '../styles/global.css'
import { createRoot } from 'react-dom/client'
import { Child, Teacher } from './kruemelParts'

createRoot(document.getElementById('root')!).render(
  <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
    <Teacher />
    <Child name="Kind 1" userId="device-1" />
    <Child name="Kind 2" userId="device-2" />
  </div>,
)
