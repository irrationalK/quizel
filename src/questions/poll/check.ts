import type { CheckResult } from '../../core/types'

/** Umfragen haben keine richtige Antwort – es wird nichts bewertet. */
export function pollCheck(): CheckResult {
  return { correctness: 0 }
}
