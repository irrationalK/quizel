import { useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { signOut } from '../lib/auth'
import { Logo, Menu, SlidingMarker, type MenuItem } from '../ui'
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
  const nav = useRef<HTMLElement>(null)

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
          <nav ref={nav} className={styles.nav} aria-label="Hauptbereiche">
            <SlidingMarker container={nav} active={activeIndex} />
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
        {/* je Seite neu: erscheint weich */}
        <div key={pathname} className="fade-in">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
