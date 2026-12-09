import { configure } from '@testing-library/react'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// Seiten werden per lazy() nachgeladen; auf langsamen CI-Rechnern dauert das länger als 1 s.
configure({ asyncUtilTimeout: 5000 })
