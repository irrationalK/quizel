import { Link, Outlet } from 'react-router-dom'
import { Logo } from '../ui'
import styles from './Layout.module.css'

export function Layout() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to="/" className={styles.logoLink} aria-label="Quizel – Startseite">
          <Logo />
        </Link>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
