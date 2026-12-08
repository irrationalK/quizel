import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { checkTeacher, isAccountSession } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { AuthContext, type AuthState } from './AuthContext'

type Teacher = { userId: string; ok: boolean }

/** Stellt die aktuelle Supabase-Sitzung und die Lehrkraft-Freigabe der ganzen App bereit. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(Boolean(supabase))
  const [teacher, setTeacher] = useState<Teacher | null>(null)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setSessionLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setSessionLoading(false)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  // Freigabe einmal je angemeldetem Konto prüfen
  const userId = isAccountSession(session) ? session!.user.id : null
  useEffect(() => {
    if (!userId) return
    let active = true
    checkTeacher().then((ok) => {
      if (active) setTeacher({ userId, ok })
    })
    return () => {
      active = false
    }
  }, [userId])

  const value = useMemo<AuthState>(() => {
    const teacherKnown = !userId || teacher?.userId === userId
    return {
      configured: Boolean(supabase),
      loading: sessionLoading || !teacherKnown,
      session,
      signedIn: Boolean(userId),
      isTeacher: Boolean(userId && teacher?.userId === userId && teacher.ok),
    }
  }, [session, sessionLoading, teacher, userId])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
