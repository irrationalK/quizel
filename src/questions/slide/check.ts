import type { CheckResult } from '../../core/types'

/** Infofolien werden nicht geprüft (kein Antwortteil). */
export function slideCheck(): CheckResult {
  return { correctness: 0 }
}
