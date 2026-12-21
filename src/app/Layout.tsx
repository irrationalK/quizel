import { useLayoutEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { signOut } from '../lib/auth'
import { Logo, Menu, type MenuItem } from '../ui'
import { useAuth } from './auth/AuthContext'
import styles from './Layout.module.css'

/** Hauptbereiche der Lehrkraft; `match` bestimmt, welcher Bereich gerade aktiv ist */
const SECTIONS: { to: string; label: string; match(path: string): boolean }[] = [
  {
    to: '/host',
    label: 'Bibliothek',
    match: (p) => p === '/host' || p.startsWith('/host/quiz/'),
  },
  {
    to: '/host/hausaufgaben',
    label: 'Hausaufgaben',
    match: (p) => p.startsWith('/host/hausaufgaben'),
  },
  {
    to: '/host/games',
    label: 'Auswertungen',
    match: (p) => p === '/host/games' || /^\/host\/game\/[^/]+\/results/.test(p),
  },
  { to: '/host/teams', label: 'Kurslisten', match: (p) => p.startsWith('/host/teams') },
]

type Box = { left: number; top: number; width: number; height: number }

/** Gelbe Markierung des aktiven Bereichs; gleitet beim Wechsel zum neuen Link */
function useIndicator(active: number) {
  const nav = useRef<HTMLElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  // erst nach der ersten Messung animieren (sonst gleitet sie beim Laden von links herein)
  const [animate, setAnimate] = useState(false)

  useLayoutEffect(() => {
    const el = nav.current
    if (!el) return
    const measure = () => {
      const link = active >= 0 ? (el.children[active + 1] as HTMLElement | undefined) : undefined
      setBox(
        link
          ? {
              left: link.offsetLeft,
              top: link.offsetTop,
              width: link.offsetWidth,
              height: link.offsetHeight,
            }
          : null,
      )
    }
    measure()
    const id = requestAnimationFrame(() => setAnimate(true))
    if (typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(id)
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => {
      cancelAnimationFrame(id)
      ro.disconnect()
    }
  }, [active])

  return { nav, box, animate }
}

const GUIDE_BASE = 'https://pausenbrot.net/'

function openGuide(page: string) {
  window.open(GUIDE_BASE + page, '_blank', 'noopener')
}

export function Layout() {
  const { isTeacher, signedIn, session } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [busy, setBusy] = useState(false)
  const activeIndex = SECTIONS.findIndex((s) => s.match(pathname))
  const indicator = useIndicator(isTeacher ? activeIndex : -1)

  async function onSignOut() {
    setBusy(true)
    try {
      await signOut()
      navigate('/login')
    } finally {
      setBusy(false)
    }
  }

  const email = session?.user.email ?? ''
  const accountItems: MenuItem[] = [
    ...(email
      ? [
          {
            info: (
              <>
                <span className={styles.muted}>angemeldet als</span>
                <br />
                {email}
              </>
            ),
          },
        ]
      : []),
    ...(isTeacher
      ? [
          { label: 'Konto', onSelect: () => navigate('/host/konto'), separated: Boolean(email) },
          // Kurzanleitungen auf pausenbrot.net (neuer Tab)
          { label: 'Anleitung Quizel', onSelect: () => openGuide('quizel-anleitung.html') },
          {
            label: 'Anleitung Lernkrümel',
            onSelect: () => openGuide('lernkruemel-anleitung.html'),
          },
        ]
      : []),
    {
      label: 'Abmelden',
      onSelect: () => void onSignOut(),
      disabled: busy,
      separated: Boolean(email) && !isTeacher,
    },
  ]

  return (
    <div className={styles.shell}>
      <header className={[styles.header, signedIn && styles.bar].filter(Boolean).join(' ')}>
        <Link
          to={isTeacher ? '/host' : '/'}
          className={styles.logoLink}
          aria-label="Quizel – Startseite"
        >
          <Logo />
        </Link>
        {isTeacher && (
          <nav ref={indicator.nav} className={styles.nav} aria-label="Hauptbereiche">
            <span
              aria-hidden="true"
              className={
                indicator.animate ? `${styles.indicator} ${styles.sliding}` : styles.indicator
              }
              style={
                indicator.box
                  ? {
                      width: indicator.box.width,
                      height: indicator.box.height,
                      transform: `translate(${indicator.box.left}px, ${indicator.box.top}px)`,
                    }
                  : { opacity: 0 }
              }
            />
            {SECTIONS.map((s, i) => {
              const active = i === activeIndex
              return (
                <Link
                  key={s.to}
                  to={s.to}
                  className={active ? `${styles.navLink} ${styles.active}` : styles.navLink}
                  aria-current={active ? 'page' : undefined}
                >
                  {s.label}
                </Link>
              )
            })}
          </nav>
        )}
        {signedIn && (
          <Menu
            className={styles.account}
            buttonClassName={styles.accountButton}
            size="sm"
            ariaLabel="Konto"
            label={
              <>
                <span className={styles.avatar} aria-hidden="true">
                  {(email[0] ?? '?').toUpperCase()}
                </span>
                Konto <span aria-hidden="true">▾</span>
              </>
            }
            items={accountItems}
          />
        )}
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
