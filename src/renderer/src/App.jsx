import { useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { MotionConfig, motion } from 'motion/react'
import { EASE } from './lib/ease.js'
import { ImportError } from './components/ImportError.jsx'
import { Shortcuts } from './components/Shortcuts.jsx'
import { api } from './lib/api.js'
import { useApp } from './state/AppState.jsx'
import { StageCanvas } from './stage/StageCanvas.jsx'
import { TopBar } from './components/Shell.jsx'
import { NAV } from './lib/nav.js'
import { CommandPalette } from './components/CommandPalette.jsx'
import { DropOverlay } from './components/Overlays.jsx'
import { Toaster } from './components/toaster.jsx'
import Overview from './pages/Overview.jsx'
import TimelinePage from './pages/TimelinePage.jsx'
import Alerts from './pages/Alerts.jsx'
import CasesPage from './pages/CasesPage.jsx'
import ImportPage from './pages/ImportPage.jsx'

// these screens, and every screen on the first run, let the 3D stage show through
const OPEN = ['', 'alerts']

export default function App() {
  const nav = useNavigate()
  const { startImport, run, firstRun } = useApp()
  const { resolvedTheme } = useTheme()
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const closeHelp = useCallback(() => setHelp(false), [])
  const main = useRef(null)
  const screen = useLocation().pathname.split('/')[1]

  useEffect(() => {
    main.current?.scrollTo(0, 0)
  }, [screen])

  // keep the native window frame in step with the chosen theme
  useEffect(() => {
    if (resolvedTheme) api.setTitleBarTheme(resolvedTheme === 'dark').catch(() => {})
  }, [resolvedTheme])

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey
      if (e.key === '?' && !mod && !e.target.closest?.('input, textarea, [role="dialog"]')) {
        e.preventDefault()
        setHelp(true)
        return
      }
      if (!mod) return
      const k = e.key.toLowerCase()
      if (k === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      } else if (k === 'o') {
        e.preventDefault()
        startImport('dialog')
      } else if (NAV.some((n) => n.keys === e.key)) {
        e.preventDefault()
        nav(NAV.find((n) => n.keys === e.key).to)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nav, startImport])

  // show progress once an import is under way, not while the file is being picked
  useEffect(() => {
    if (run.phase === 'running') nav('/import')
  }, [run.phase, nav])

  const closePalette = useCallback(() => setPalette(false), [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <StageCanvas scroller={main} />
        <TopBar onPalette={() => setPalette(true)} onHelp={() => setHelp(true)} />
        <main className="main" id="main" ref={main}>
          <motion.div
            key={firstRun ? 'first-run' : screen}
            className={firstRun || OPEN.includes(screen) ? 'route' : 'route route--solid'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/timeline" element={<TimelinePage />} />
              <Route path="/alerts/:id?" element={<Alerts />} />
              <Route path="/cases" element={<CasesPage />} />
              <Route path="/import" element={<ImportPage />} />
              <Route path="*" element={<Overview />} />
            </Routes>
          </motion.div>
        </main>
        <CommandPalette open={palette} onClose={closePalette} />
        <DropOverlay />
        <ImportError />
        <Shortcuts open={help} onClose={closeHelp} />
        <Toaster />
      </div>
    </MotionConfig>
  )
}
