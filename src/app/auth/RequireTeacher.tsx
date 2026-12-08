import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Card } from '../../ui'
import page from '../Page.module.css'
import { useAuth } from './AuthContext'
import { NotTeacherNotice } from './NotTeacherNotice'

/** Schützt Seiten, die nur die angemeldete Lehrkraft sehen darf. */
export function RequireTeacher({ children }: { children: ReactNode }) {
  const { configured, loading, signedIn, isTeacher } = useAuth()
  const location = useLocation()

  if (!configured) {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft">
          <h2>Anmeldung nicht verfügbar</h2>
          <p>Supabase ist in diesem Build nicht konfiguriert.</p>
        </Card>
      </div>
    )
  }
  if (loading) {
    return <p className={page.muted}>Lade …</p>
  }
  if (signedIn && !isTeacher) {
    return <NotTeacherNotice />
  }
  if (!isTeacher) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return children
}
