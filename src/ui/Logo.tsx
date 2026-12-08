import styles from './Logo.module.css'

/** Schriftzug „Quizel“ (Arbeitstitel). */
export function Logo() {
  return (
    <span className={styles.logo}>
      Quizel<span className={styles.dot}>.</span>
    </span>
  )
}
