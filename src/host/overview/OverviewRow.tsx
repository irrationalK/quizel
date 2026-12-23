import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Menu, type MenuItem } from '../../ui'
import styles from './Overview.module.css'

/** Liste aus breiten Zeilen (Hausaufgaben, Auswertungen) */
export function OverviewList({ children }: { children: ReactNode }) {
  return <ul className={styles.rows}>{children}</ul>
}

type RowProps = {
  /** Ziel der ganzen Zeile */
  to: string
  title: string
  meta: ReactNode
  /** Mitte: Fortschritt, Sticker, „Zum Beamer“ */
  middle?: ReactNode
  /** rechts: Frist bzw. Restzeit */
  aside?: ReactNode
  menu: MenuItem[]
}

/** Eine Zeile: überall anklickbar (Link über die ganze Fläche), Seltenes im Menü „⋯“ */
export function OverviewRow({ to, title, meta, middle, aside, menu }: RowProps) {
  return (
    <li className={styles.row}>
      <div className={styles.rowText}>
        <h3>
          <Link to={to} className={styles.rowLink}>
            {title}
          </Link>
        </h3>
        <p className={styles.small}>{meta}</p>
      </div>
      {middle && <div className={styles.rowMiddle}>{middle}</div>}
      {aside && <div className={styles.rowAside}>{aside}</div>}
      <Menu
        className={styles.rowMenu}
        size="sm"
        label="⋯"
        ariaLabel={`Aktionen für „${title}“`}
        items={menu}
      />
    </li>
  )
}

/** Balken „7 / 12 erledigt“ – der Text daneben sagt dasselbe */
export function Progress({ value, max }: { value: number; max: number }) {
  const share = max > 0 ? Math.min(1, value / max) : 0
  return (
    <span className={styles.progress} aria-hidden="true">
      <span
        className="grow-x"
        style={{ width: `${share * 100}%` }}
        data-edge={(share > 0 && share < 1) || undefined}
      />
    </span>
  )
}
