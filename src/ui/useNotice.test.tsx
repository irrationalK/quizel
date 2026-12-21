import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNotice } from './useNotice'

describe('useNotice', () => {
  afterEach(() => vi.useRealTimers())

  it('blendet die Meldung nach einiger Zeit aus', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useNotice(5000))
    act(() => result.current[1]('„Neues Quiz“ wurde gelöscht.'))
    expect(result.current[0]).toBe('„Neues Quiz“ wurde gelöscht.')
    act(() => vi.advanceTimersByTime(4900))
    expect(result.current[0]).not.toBeNull()
    act(() => vi.advanceTimersByTime(200))
    expect(result.current[0]).toBeNull()
  })
})
