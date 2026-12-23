import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import styles from './Overview.module.css'

/** Kopf einer Detailseite: zurück, Titel, eine Zeile Angaben, Aktionen rechts */
export function DetailHead({
  back,
  title,
  meta,
  children,
  actions,
}: {
  back: { to: string; label: string }
  title: string
  meta: ReactNode
  /** Zusätzliches unter den Angaben (Hinweis, Sticker) */
  children?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className={styles.head}>
      <Link to={back.to} className={styles.back}>
        ← {back.label}
      </Link>
      <div className={styles.headText}>
        <h1>{title}</h1>
        <p className={styles.meta}>{meta}</p>
        {children}
      </div>
      {actions && <div className={styles.headActions}>{actions}</div>}
    </header>
  )
}
