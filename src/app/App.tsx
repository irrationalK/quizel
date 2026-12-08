import { HashRouter, Route, Routes } from 'react-router-dom'
import { HostLibraryPage } from '../host/HostLibraryPage'
import { LoginPage } from '../host/LoginPage'
import { HomePage } from '../player/HomePage'
import { JoinPage } from '../player/JoinPage'
import { Layout } from './Layout'
import { NotFoundPage } from './NotFoundPage'
import { StyleguidePage } from './styleguide/StyleguidePage'

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="join/:pin" element={<JoinPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="host" element={<HostLibraryPage />} />
          <Route path="styleguide" element={<StyleguidePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
