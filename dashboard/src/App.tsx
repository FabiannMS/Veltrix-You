import { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router'
import { AUTH_CHANGE_EVENT, isNativeApp } from '@/lib/api'
import DownloadPage from './routes/download'
import LoginPage from './routes/login'
import DashboardLayout from './routes/dashboard-layout'
import ProvidersPage from './routes/providers'
import PersonalityPage from './routes/personality'
import TunnelPage from './routes/tunnel'
import OverviewPage from './routes/overview'
import CombosPage from './routes/combos'
import ChatPage from './routes/chat'
import SkillsPage from './routes/skills'

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token'))
  const native = isNativeApp()

  useEffect(() => {
    function syncToken() { setToken(localStorage.getItem('token')) }
    window.addEventListener('storage', syncToken)
    window.addEventListener(AUTH_CHANGE_EVENT, syncToken)
    return () => {
      window.removeEventListener('storage', syncToken)
      window.removeEventListener(AUTH_CHANGE_EVENT, syncToken)
    }
  }, [])

  function onLogin(t: string) {
    localStorage.setItem('token', t)
    setToken(t)
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT))
  }

  function onLogout() {
    localStorage.removeItem('token')
    setToken(null)
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT))
  }

  if (native) {
    return (
      <Routes>
        <Route path="chat" element={<ChatPage />} />
        {!token ? (
          <>
            <Route path="/login" element={<LoginPage onLogin={onLogin} />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </>
        ) : (
          <>
            <Route element={<DashboardLayout onLogout={onLogout} />}>
              <Route index element={<OverviewPage />} />
              <Route path="dashboard" element={<Navigate to="/" replace />} />
              <Route path="providers" element={<ProvidersPage />} />
              <Route path="personality" element={<PersonalityPage />} />
              <Route path="tunnel" element={<TunnelPage />} />
              <Route path="combos" element={<CombosPage />} />
              <Route path="skills" element={<SkillsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/" element={<DownloadPage />} />
      <Route path="chat" element={<ChatPage />} />
      {!token ? (
        <>
          <Route path="/login" element={<LoginPage onLogin={onLogin} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      ) : (
        <>
          <Route path="/login" element={<Navigate to="/dashboard" replace />} />
          <Route element={<DashboardLayout onLogout={onLogout} />}>
            <Route path="dashboard" element={<OverviewPage />} />
            <Route path="providers" element={<ProvidersPage />} />
            <Route path="personality" element={<PersonalityPage />} />
            <Route path="tunnel" element={<TunnelPage />} />
            <Route path="combos" element={<CombosPage />} />
            <Route path="skills" element={<SkillsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  )
}
