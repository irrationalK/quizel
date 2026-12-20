import { useState } from 'react'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { signOut } from '../lib/auth'
import { Button, Logo } from '../ui'
import { useAuth } from './auth/AuthContext'
import styles from './Layout.module.css'

export function Layout() {
  const { isTeacher, signedIn } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function onSignOut() {
    setBusy(true)
    try {
      await signOut()
      navigate('/login')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link
          to={isTeacher ? '/host' : '/'}
          className={styles.logoLink}
          aria-label="Quizel – Startseite"
        >
          <Logo />
        </Link>
        {signedIn && (
          <nav className={styles.nav} aria-label="Lehrkraft">
            {isTeacher && <Link to="/host">Bibliothek</Link>}
            {isTeacher && <Link to="/host/hausaufgaben">Hausaufgaben</Link>}
            {isTeacher && <Link to="/host/konto">Konto</Link>}
            <Button tone="paper" size="sm" onClick={onSignOut} disabled={busy}>
              Abmelden
            </Button>
          </nav>
        )}
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
