import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** QR-Code wird im Browser erzeugt – kein externer Dienst (CLAUDE.md 2). */
export function JoinQr({ url, className }: { url: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 640,
      color: { dark: '#1F1F1F', light: '#FFFBF3' },
    }).then(
      (data) => active && setSrc(data),
      () => active && setSrc(null),
    )
    return () => {
      active = false
    }
  }, [url])
  if (!src) return <div className={className} aria-hidden="true" />
  return <img className={className} src={src} alt={`QR-Code zum Beitreten: ${url}`} />
}
