import { HashRouter, Route, Routes } from 'react-router-dom'
import { HostLibraryPage } from '../host/HostLibraryPage'
import { LoginPage } from '../host/LoginPage'
import { NewPasswordPage } from '../host/NewPasswordPage'
import { HomePage } from '../player/HomePage'
import { JoinPage } from '../player/JoinPage'
import { AuthProvider } from './auth/AuthProvider'
import { RequireTeacher } from './auth/RequireTeacher'
import { Layout } from './Layout'
import { NotFoundPage } from './NotFoundPage'
import { StyleguidePage } from './styleguide/StyleguidePage'

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="join/:pin" element={<JoinPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="login/neues-passwort" element={<NewPasswordPage />} />
        <Route
          path="host"
          element={
            <RequireTeacher>
              <HostLibraryPage />
            </RequireTeacher>
          }
        />
        <Route
          path="styleguide"
          element={
            <RequireTeacher>
              <StyleguidePage />
            </RequireTeacher>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
