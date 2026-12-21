import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isCardCode } from '../../core/kruemel'
import { Button, Card, Input } from '../../ui'
import { errorMessage } from '../backend'
import { useKruemel } from './context'
import logo from './lernkruemel-logo.webp'
import styles from './Kruemel.module.css'

/** Ohne Anmeldung: Karte scannen oder Code eintippen. */
export function RedeemForm({ initialError = null }: { initialError?: string | null }) {
  const { backend, setMe } = useKruemel()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(initialError)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!isCardCode(code)) {
      setError('Der Code hat 8 Zeichen, z. B. K7M2-X9PQ.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const me = await backend.redeem(code)
      if (!me) {
        setError('Diesen Code gibt es nicht. Prüfe ihn noch einmal.')
      } else {
        setMe(me)
        navigate('/', { replace: true })
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card pop className={styles.question}>
      <img className={styles.mascot} src={logo} alt="" width={512} height={512} />
      <h1>Scanne deine Lernkrümel-Karte</h1>
      <p className={styles.muted}>
        Öffne die Kamera und scanne den QR-Code auf deiner Karte. Oder tippe den Code ein.
      </p>
      <form
        className={styles.question}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Input
          label="Code deiner Karte"
          mono
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="K7M2-X9PQ"
          maxLength={12}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Einen Moment …' : 'Anmelden'}
        </Button>
      </form>
    </Card>
  )
}
