import { useEffect, useState } from 'react'
import page from '../../app/Page.module.css'
import { formatBytes, STORAGE_LIMIT_BYTES } from '../../core/images'
import * as images from '../../lib/images'
import { Button, Card, useConfirm } from '../../ui'
import styles from './Library.module.css'

export type ImageStorageApi = {
  canUploadImages(): Promise<boolean>
  storageUsedBytes(): Promise<number>
  listMyImages(): Promise<{ size: number }[]>
  deleteUnusedImages(): Promise<{ count: number; bytes: number }>
}

type Usage = { used: number; mine: number; count: number }

/** Speicher-Übersicht (Free-Plan: 1 GB) – nur für Lehrkräfte mit Bild-Upload. */
export function ImageStorage({ api = images }: { api?: ImageStorageApi }) {
  const { confirm, dialog } = useConfirm()
  const [allowed, setAllowed] = useState(false)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        if (!(await api.canUploadImages())) return
        const [used, files] = await Promise.all([api.storageUsedBytes(), api.listMyImages()])
        if (!active) return
        setAllowed(true)
        setUsage({ used, mine: files.reduce((s, f) => s + f.size, 0), count: files.length })
      } catch (e) {
        if (active) setMessage(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => {
      active = false
    }
  }, [api, reload])

  async function onCleanup() {
    const ok = await confirm({
      title: 'Ungenutzte Bilder löschen?',
      message:
        'Gelöscht werden Bilder, die in keinem deiner Quizze mehr vorkommen. Das lässt sich nicht rückgängig machen.',
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const { count, bytes } = await api.deleteUnusedImages()
      setMessage(
        count === 0
          ? 'Keine ungenutzten Bilder gefunden.'
          : `${count} ${count === 1 ? 'Bild' : 'Bilder'} gelöscht (${formatBytes(bytes)} frei).`,
      )
      setReload((n) => n + 1)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!allowed || !usage) return null
  const share = Math.min(1, usage.used / STORAGE_LIMIT_BYTES)
  return (
    <Card tone="paper" className={page.stack}>
      <h2>Speicher für Bilder</h2>
      <div
        className={styles.meter}
        role="meter"
        aria-label="Belegter Speicher"
        aria-valuemin={0}
        aria-valuemax={STORAGE_LIMIT_BYTES}
        aria-valuenow={usage.used}
        style={{ ['--share' as string]: share }}
      />
      <p className={styles.meta}>
        {formatBytes(usage.used)} von 1 GB belegt · deine Bilder: {usage.count} (
        {formatBytes(usage.mine)})
      </p>
      <div className={styles.actions}>
        <Button tone="paper" size="sm" disabled={busy} onClick={() => void onCleanup()}>
          Nicht verwendete Bilder löschen
        </Button>
      </div>
      {message && (
        <p role="status" className={styles.meta}>
          {message}
        </p>
      )}
      {dialog}
    </Card>
  )
}
