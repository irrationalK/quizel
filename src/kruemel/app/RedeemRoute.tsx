import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '../backend'
import { useKruemel } from './context'
import styles from './Kruemel.module.css'
import { RedeemForm } from './RedeemForm'

/** Ziel des QR-Codes: #/karte/CODE – Karte einlösen, dann zu „Meine Hausaufgaben“. */
export function RedeemRoute() {
  const { code = '' } = useParams()
  const { backend, setMe } = useKruemel()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    backend.redeem(code).then(
      (me) => {
        if (!me) {
          setError('Diese Karte gilt nicht (mehr). Frag deine Lehrkraft nach einer neuen Karte.')
          return
        }
        setMe(me)
        navigate('/', { replace: true })
      },
      (e: unknown) => setError(errorMessage(e)),
    )
  }, [backend, code, navigate, setMe])

  if (error) return <RedeemForm initialError={error} />
  return <p className={styles.muted}>Karte wird geprüft …</p>
}
