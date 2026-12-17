import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { FileDown, FileUp, Moon, RotateCw, Sparkles } from 'lucide-react'
import {
  CommandPalette as BoardPalette,
  CommandPaletteItem,
  CommandPaletteSection
} from '@/components/base/command-palette/command-palette'
import { Badge } from './ui.jsx'
import { useApp } from '../state/AppState.jsx'
import { api } from '../lib/api.js'
import { exportReport } from '../lib/actions.js'
import { NAV } from '../lib/nav.js'
import { fmtImported, fmtNum, SEV } from '../lib/format.js'

export function CommandPalette({ open, onClose }) {
  const { alerts, imports, activeId, setActive, startImport, toast, canSample } = useApp()
  const nav = useNavigate()
  const { resolvedTheme, setTheme } = useTheme()
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (open) {
      setQuery('')
    }
  }, [open])

  const all = useMemo(() => {
    const go = (fn) => () => {
      onClose()
      fn()
    }
    const list = [
      ...NAV.map((n) => ({
        group: 'Go to',
        id: `nav-${n.to}`,
        label: n.label,
        Icon: n.icon,
        hint: `Ctrl ${n.keys}`,
        run: go(() => nav(n.to))
      })),
      {
        group: 'Actions',
        id: 'import',
        label: 'Add a case…',
        Icon: FileUp,
        keywords: 'import log file csv new open',
        hint: 'Ctrl O',
        run: go(() => startImport('dialog'))
      },
      ...(canSample
        ? [
            {
              group: 'Actions',
              id: 'sample',
              label: 'Analyse the sample dataset',
              Icon: Sparkles,
              keywords: 'demo example',
              run: go(() => startImport('sample'))
            }
          ]
        : []),
      {
        group: 'Actions',
        id: 'report',
        label: 'Export report as PDF or HTML',
        Icon: FileDown,
        keywords: 'save print',
        run: go(() => exportReport(activeId, toast))
      },
      {
        group: 'Actions',
        id: 'rewrite',
        label: 'Rewrite all explanations',
        Icon: RotateCw,
        keywords: 'ai model ollama regenerate',
        run: go(async () => {
          try {
            const res = await api.startExplain(activeId, true)
            toast({
              title: res.started ? 'Rewriting explanations' : 'Already running',
              body: `${res.total} alerts`,
              tone: 'info'
            })
          } catch (err) {
            toast({ title: 'Could not start', body: err.message, tone: 'error' })
          }
        })
      },
      {
        group: 'Actions',
        id: 'theme',
        label: resolvedTheme === 'light' ? 'Switch to dark theme' : 'Switch to light theme',
        Icon: Moon,
        keywords: 'dark light mode appearance',
        // Switching the theme stops all transitions. Done while this window is closing, its
        // closing never ends and an invisible layer blocks the app, so it waits for that.
        run: go(() => setTimeout(() => setTheme(resolvedTheme === 'light' ? 'dark' : 'light'), 260))
      },
      ...alerts.map((a) => ({
        group: 'Alerts',
        id: `alert-${a.id}`,
        label: a.title,
        sub: `${a.ruleId} · ${a.subject || ''}`,
        severity: a.severity,
        keywords: `${a.summary} ${a.status}`,
        run: go(() => nav(`/alerts/${a.id}`))
      })),
      ...(imports || [])
        .filter((i) => i.id !== activeId)
        .map((i) => ({
          group: 'Switch case',
          id: `imp-${i.id}`,
          label: i.filename,
          sub: `${fmtImported(i.importedAt)} · ${fmtNum(i.rowCount)} rows`,
          run: go(() => setActive(i.id))
        }))
    ]
    return list
  }, [
    alerts,
    imports,
    activeId,
    resolvedTheme,
    nav,
    onClose,
    setActive,
    setTheme,
    startImport,
    toast,
    canSample
  ])

  const shown = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!tokens.length) {
      let alertCount = 0
      return all.filter((i) => i.group !== 'Alerts' || ++alertCount <= 5)
    }
    return all
      .filter((i) => {
        const hay = `${i.label} ${i.sub || ''} ${i.group} ${i.keywords || ''}`.toLowerCase()
        return tokens.every((t) => hay.includes(t))
      })
      .slice(0, 40)
  }, [all, query])

  const groups = [...new Set(shown.map((i) => i.group))]

  return (
    <BoardPalette
      isOpen={open}
      onOpenChange={(next) => !next && onClose()}
      shortcut={false}
      aria-label="Search"
      placeholder="Search alerts, pages and actions"
      inputValue={query}
      onInputChange={setQuery}
      filter={null}
      onAction={(key) => shown.find((i) => i.id === key)?.run()}
      emptyState={`Nothing matches “${query}”.`}
    >
      {groups.map((group) => (
        <CommandPaletteSection key={group} title={group}>
          {shown
            .filter((i) => i.group === group)
            .map((item) => (
              <CommandPaletteItem
                key={item.id}
                id={item.id}
                textValue={item.label}
                description={item.hint}
              >
                <span className="palette-icon">
                  {item.severity ? (
                    <Badge tone={item.severity}>{SEV[item.severity].label[0]}</Badge>
                  ) : item.Icon ? (
                    <item.Icon size={16} />
                  ) : null}
                </span>
                <span className="truncate">{item.label}</span>
                {item.sub && <span className="tiny muted truncate">{item.sub}</span>}
              </CommandPaletteItem>
            ))}
        </CommandPaletteSection>
      ))}
    </BoardPalette>
  )
}
