import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import page from '../app/Page.module.css'
import { Button, Card, Highlight, Input } from '../ui'

const PIN_LENGTH = 6

/** Startseite für SuS: PIN eingeben. */
export function HomePage() {
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string>()

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pin.length !== PIN_LENGTH) {
      setError(`Die PIN hat ${PIN_LENGTH} Ziffern.`)
      return
    }
    navigate(`/join/${pin}`)
  }

  return (
    <div className={page.narrow}>
      <h1>
        Mach <Highlight>mit!</Highlight>
      </h1>
      <Card pop>
        <form onSubmit={onSubmit} noValidate className={page.stack}>
          <Input
            label="Spiel-PIN"
            mono
            inputMode="numeric"
            autoComplete="off"
            placeholder="000000"
            maxLength={PIN_LENGTH}
            value={pin}
            error={error}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))
              setError(undefined)
            }}
          />
          <Button type="submit" size="lg" block>
            Los geht’s
          </Button>
        </form>
      </Card>
      <p className={page.muted}>Die PIN steht am Beamer. Du kannst auch den QR-Code scannen.</p>
    </div>
  )
}
