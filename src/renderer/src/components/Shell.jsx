import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { RotateCw, Search } from 'lucide-react'
import { Dialog as AriaDialog, DialogTrigger, Pressable } from 'react-aria-components'
import { Popover } from '@animate-ui/react/primitives/react-aria/popover'
import { Kbd } from '@/components/base/kbd/kbd'
import LineSidebar from '../reactbits/LineSidebar/LineSidebar.jsx'
import { Button, Check, Pick, Spinner, Toggle } from './ui.jsx'
import logo from '../assets/logo.svg'
import { api } from '../lib/api.js'
import { NAV } from '../lib/nav.js'
import { useApp } from '../state/AppState.jsx'
import { fmtNum } from '../lib/format.js'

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

      <div className="sidebar-foot">
        <span className="small muted">{dark ? 'Dark mode' : 'Light mode'}</span>
        <Toggle label="Dark mode" checked={dark} onChange={(v) => setTheme(v ? 'dark' : 'light')} />
      </div>
    </aside>
  )
}

function ImportSelector() {
  const { imports, active, setActive } = useApp()
  const nav = useNavigate()
  const options = [
    ...(imports || []).map((i) => ({
      value: String(i.id),
      label: `${i.filename} · ${fmtNum(i.rowCount)} rows`,
      tag: `${i.alertCount} alerts`
    })),
    { value: 'import', label: 'Import another file…' }
  ]

  return (
    <div className="row row--tight">
      <span className="muted">Case</span>
      <Pick
        label="Case"
        placeholder="No file imported"
        options={options}
        value={active ? String(active.id) : ''}
        onChange={(v) => (v === 'import' ? nav('/import') : setActive(Number(v)))}
      />
    </div>
  )
}

function OllamaPopover() {
  const { ollama, settings, saveSettings, activeId, refreshOllama, toast, explain } = useApp()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) refreshOllama()
  }, [open, refreshOllama])

  let label = 'Checking Ollama'
  let tone = 'gray'
  if (ollama) {
    if (!ollama.running) {
      label = 'Ollama offline'
      tone = 'red'
    } else if (!ollama.modelInstalled) {
      label = 'Model missing'
      tone = 'orange'
    } else {
      label = `Ollama · ${ollama.model}`
      tone = 'green'
    }
  }

  const regenerate = async () => {
    setBusy(true)
    try {
      const res = await api.startExplain(activeId, true)
      toast({
        title: res.started ? 'Rewriting explanations' : 'Already running',
        body: `${res.total} alerts with ${settings?.model}`,
        tone: 'info'
      })
    } catch (err) {
      toast({ title: 'Could not start', body: err.message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="push">
      <DialogTrigger isOpen={open} onOpenChange={setOpen}>
        <Pressable>
          <Button>
            {explain ? (
              <>
                <Spinner />
                Explaining {explain.done}/{explain.total}
              </>
            ) : (
              <>
                <span className={`status-dot tone-${tone}`} />
                {label}
              </>
            )}
          </Button>
        </Pressable>

        <Popover className="pop" placement="bottom end" offset={8}>
          <AriaDialog className="stack" aria-label="Local model">
            <div>
              <p className="strong">Local model</p>
              <p className="small muted">
                Rules decide what is suspicious. The model only writes the plain-language
                explanation, and everything stays on this machine.
              </p>
            </div>

            {!ollama?.running ? (
              <p className="small error-text">
                Ollama is not running. Start it with <code>ollama serve</code>. Alerts still work,
                with standard descriptions.
              </p>
            ) : ollama.models.length === 0 ? (
              <p className="small muted">
                No models installed. Run <code>ollama pull {settings?.model}</code>
              </p>
            ) : (
              <Pick
                label="Model"
                placeholder="Pick a model"
                options={ollama.models.map((m) => ({
                  value: m.name,
                  label: m.name,
                  tag: [m.params, m.sizeMb && `${m.sizeMb} MB`].filter(Boolean).join(' · ')
                }))}
                value={settings?.model}
                onChange={(model) => saveSettings({ model })}
              />
            )}
            {ollama?.running && !ollama.modelInstalled && ollama.models.length > 0 && (
              <p className="small warn-text">
                {settings?.model} is not installed. Pick one above or run ollama pull.
              </p>
            )}

            <Check
              checked={!!settings?.autoExplain}
              onChange={(autoExplain) => saveSettings({ autoExplain })}
            >
              Explain alerts after an import
            </Check>

            <Button
              disabled={busy || !activeId || !ollama?.running || !ollama?.modelInstalled}
              onClick={regenerate}
            >
              <RotateCw size={14} />
              Rewrite all explanations
            </Button>
          </AriaDialog>
        </Popover>
      </DialogTrigger>
    </div>
  )
}

export function TopBar({ onPalette }) {
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
  return (
    <header className="topbar">
      <ImportSelector />
      <OllamaPopover />
      <Button onClick={onPalette} aria-label="Open command palette">
        <Search size={14} />
        Search
        <span className="row row--tight">
          <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </Button>
    </header>
  )
}
