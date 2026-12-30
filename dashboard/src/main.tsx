import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router'
import { ThemeProvider } from './lib/theme-context'
import { isNativeApp } from './lib/api'
import App from './App'
import './styles/globals.css'

const Router = isNativeApp() ? HashRouter : BrowserRouter
if (isNativeApp()) {
  document.title = 'Veltrix'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <ThemeProvider>
        <Routes>
          <Route path="/*" element={<App />} />
        </Routes>
      </ThemeProvider>
    </Router>
  </StrictMode>
)
