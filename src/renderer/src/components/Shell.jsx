import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { FileDown, Keyboard, Moon, Search, Sun } from 'lucide-react'
import { exportReport } from '../lib/actions.js'
import { api } from '../lib/api.js'
import { NAV } from '../lib/nav.js'
import { useApp } from '../state/AppState.jsx'
import { AiStatus } from './AiStatus.jsx'
import { Hint } from './ui.jsx'

const isMac = /Mac/i.test(navigator.platform)

function Tool({ label, icon: Icon, onClick }) {
  return (
    <Hint text={label}>
      <button type="button" className="tool" aria-label={label} onClick={onClick}>
        <Icon size={17} />
      </button>
    </Hint>
  )
}

function useFullScreen() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    api.isFullScreen().then(setFull, () => {}) // the page may be reloaded in full screen
    return api.onFullScreen(setFull)
  }, [])
  return full
}

/** The only bar in the app; it is also the window's title bar, so it can be dragged. */
export function TopBar({ onPalette, onHelp }) {
  const { activeId, alerts, toast } = useApp()
  const { resolvedTheme, setTheme } = useTheme()
  const full = useFullScreen()
  const dark = resolvedTheme === 'dark'
  const urgent = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  ).length

  return (
    <header className="topbar" data-mac={isMac ? '' : undefined} data-full={full ? '' : undefined}>
      <span className="brand">Analog</span>
      <nav className="nav" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-item">
            {n.label}
            {n.to === '/alerts' && urgent > 0 && (
              <span className="nav-count" aria-label={`${urgent} new and urgent`}>
                {urgent}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <span className="push" />
      <AiStatus />
      <div className="tools">
        <Tool label={`Search (${isMac ? '⌘' : 'Ctrl'} K)`} icon={Search} onClick={onPalette} />
        {activeId && (
          <Tool
            label="Export report"
            icon={FileDown}
            onClick={() => exportReport(activeId, toast)}
          />
        )}
        <Tool label="Keyboard shortcuts (?)" icon={Keyboard} onClick={onHelp} />
        <Tool
          label={dark ? 'Use light mode' : 'Use dark mode'}
          icon={dark ? Sun : Moon}
          onClick={() => setTheme(dark ? 'light' : 'dark')}
        />
      </div>
    </header>
  )
}
