import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { cardUrl, formatCardCode } from '../../core/kruemel'
import { listCourseLists } from '../../lib/courseLists'
import { syncStudents, type KruemelStudent } from '../../lib/kruemel'
import { Button } from '../../ui'
import styles from './Kruemel.module.css'
import logo from '../../kruemel/app/lernkruemel-logo.webp'
import { kruemelUrl } from './kruemelUrl'

type Api = {
  syncStudents(courseListId: string): Promise<KruemelStudent[]>
  courseName(courseListId: string): Promise<string>
}

const defaultApi: Api = {
  syncStudents,
  courseName: async (id) => (await listCourseLists()).find((c) => c.id === id)?.name ?? '',
}

function CardQr({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 0, width: 320 }).then(
      (data) => active && setSrc(data),
      () => active && setSrc(null),
    )
    return () => {
      active = false
    }
  }, [url])
  return src ? (
    <img className={styles.qr} src={src} alt="QR-Code der Karte" />
  ) : (
    <div className={styles.qr} />
  )
}

/** Druckansicht der Lernkrümel-Karten (#/host/karten/:courseListId, ?kind=<id> für eine Karte). */
export function CardPrintPage({ api = defaultApi }: { api?: Api }) {
  const { courseListId = '' } = useParams()
  const [params] = useSearchParams()
  const only = params.get('kind')
  const [students, setStudents] = useState<KruemelStudent[] | null>(null)
  const [course, setCourse] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([api.syncStudents(courseListId), api.courseName(courseListId)]).then(
      ([list, name]) => {
        if (!active) return
        setStudents(list.filter((s) => s.active && (!only || s.id === only)))
        setCourse(name)
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [api, courseListId, only])

  const base = kruemelUrl()
  const host = base.replace(/^https?:\/\//, '').replace(/\/$/, '')

  return (
    <div className={styles.printPage}>
      <div className={styles.printBar}>
        <Link to="/host/teams">← Kurslisten</Link>
        <Button onClick={() => window.print()} disabled={!students?.length}>
          Drucken
        </Button>
        <span>
          {students
            ? `${students.length} ${students.length === 1 ? 'Karte' : 'Karten'} · ${course}`
            : ''}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      {!students && !error && <p>Lade Karten …</p>}
      <div className={styles.cards}>
        {students?.map((s) => (
          <article key={s.id} className={styles.card} aria-label={`Karte von ${s.name}`}>
            <div className={styles.cardText}>
              <span className={styles.brand}>
                <img src={logo} alt="" />
                Lernkrümel · Hausaufgaben
              </span>
              <h2>{s.name}</h2>
              <span>{course}</span>
              <span className={styles.cardCode}>{formatCardCode(s.cardCode)}</span>
              <strong>{host}</strong>
              <span>
                QR-Code scannen oder Code eingeben.
                <br />
                Einmal scannen – gilt das ganze Schuljahr.
              </span>
            </div>
            <CardQr url={cardUrl(base, s.cardCode)} />
          </article>
        ))}
      </div>
    </div>
  )
}
