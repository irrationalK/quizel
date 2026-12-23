import { useEffect, useLayoutEffect } from 'react'

const join = (name: string | null | undefined, site: string) => (name ? `${name} – ${site}` : site)

/**
 * Titel des Browser-Tabs aus der Adresse, z. B. „Auswertung – Quizel“. Einmal je App im Router;
 * läuft vor `usePageTitle`, damit eine Seite ihren genaueren Titel darüberlegen kann.
 */
export function useRouteTitle(
  pathname: string,
  titleFor: (pathname: string) => string | null,
  site: string,
) {
  const name = titleFor(pathname)
  useLayoutEffect(() => {
    document.title = join(name, site)
  }, [pathname, name, site])
}

/** Genauerer Titel, sobald der Inhalt geladen ist, z. B. „Auswertung: Funktionen – Quizel“ */
export function usePageTitle(name: string | null | undefined, site = 'Quizel') {
  useEffect(() => {
    if (name) document.title = join(name, site)
  }, [name, site])
}
