import { useCallback, useEffect, useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { api } from './lib/api.js'
import { useApp } from './state/AppState.jsx'
import { Sidebar, TopBar } from './components/Shell.jsx'
import { NAV } from './lib/nav.js'
import { CommandPalette } from './components/CommandPalette.jsx'
import { DropOverlay } from './components/Overlays.jsx'
import { Toaster } from './components/toaster.jsx'
import Overview from './pages/Overview.jsx'
import TimelinePage from './pages/TimelinePage.jsx'
import Alerts from './pages/Alerts.jsx'
import ImportPage from './pages/ImportPage.jsx'

export default function App() {
  const nav = useNavigate()
  const { startImport } = useApp()
  const { resolvedTheme } = useTheme()
  const [palette, setPalette] = useState(false)

  // keep the native window frame in step with the chosen theme
  useEffect(() => {
    if (resolvedTheme) api.setTitleBarTheme(resolvedTheme === 'dark').catch(() => {})
  }, [resolvedTheme])

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return
      const k = e.key.toLowerCase()
      if (k === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      } else if (k === 'o') {
        e.preventDefault()
        nav('/import')
        startImport('dialog')
      } else if (NAV.some((n) => n.keys === e.key)) {
        e.preventDefault()
        nav(NAV.find((n) => n.keys === e.key).to)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nav, startImport])

  const goImport = useCallback(() => nav('/import'), [nav])

  const closePalette = useCallback(() => setPalette(false), [])

  return (
    <div className="app">
      <Sidebar />
      <div className="main-col">
        <TopBar onPalette={() => setPalette(true)} />
        <main className="main" id="main">
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/timeline" element={<TimelinePage />} />
            <Route path="/alerts/:id?" element={<Alerts />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="*" element={<Overview />} />
          </Routes>
        </main>
      </div>
      <CommandPalette open={palette} onClose={closePalette} />
      <DropOverlay onImported={goImport} />
      <Toaster />
    </div>
  )
}
