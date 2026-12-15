import { useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { FileDown, Keyboard, Search } from 'lucide-react'
import { Kbd } from '@/components/base/kbd/kbd'
import LineSidebar from '../reactbits/LineSidebar/LineSidebar.jsx'
import { Button, Toggle } from './ui.jsx'
import logo from '../assets/logo.svg'
import { exportReport } from '../lib/actions.js'
import { CaseSwitcher } from './CaseSwitcher.jsx'
import { AiStatus } from './AiStatus.jsx'
import { NAV } from '../lib/nav.js'
import { useApp } from '../state/AppState.jsx'

export function Sidebar() {
  const { alerts } = useApp()
  const { pathname } = useLocation()
  const nav = useNavigate()
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const openNew = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  ).length
  const active = NAV.findIndex((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)))

  return (
    <aside className="sidebar" aria-label="Main">
      <div className="brand">
        <img src={logo} width={28} height={28} alt="" />
        Analog
      </div>

      <CaseSwitcher />

      <LineSidebar
        items={NAV.map((n) => ({
          label: n.label,
          badge: n.to === '/alerts' && openNew > 0 ? openNew : null
        }))}
        active={active < 0 ? 0 : active}
        onItemClick={(i) => nav(NAV[i].to)}
        accentColor="var(--accent)"
        textColor="var(--fg-muted)"
        markerColor="var(--emph)"
        showIndex={false}
        markerLength={22}
        markerGap={10}
        maxShift={12}
        itemGap={26}
        fontSize={0.95}
      />

      <div className="sidebar-status">
        <AiStatus />
      </div>

      <div className="sidebar-foot">
        <span className="small muted">{dark ? 'Dark mode' : 'Light mode'}</span>
        <Toggle label="Dark mode" checked={dark} onChange={(v) => setTheme(v ? 'dark' : 'light')} />
      </div>
    </aside>
  )
}

export function TopBar({ onPalette, onHelp }) {
  const { activeId, toast } = useApp()
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
  return (
    <header className="topbar">
      <span className="push" />
      {activeId && (
        <Button onClick={() => exportReport(activeId, toast)}>
          <FileDown size={14} />
          Export report
        </Button>
      )}
      <Button onClick={onPalette} aria-label="Open command palette">
        <Search size={14} />
        Search
        <span className="row row--tight">
          <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </Button>
      <Button iconOnly leadingIcon={Keyboard} aria-label="Keyboard shortcuts" onClick={onHelp} />
    </header>
  )
}
