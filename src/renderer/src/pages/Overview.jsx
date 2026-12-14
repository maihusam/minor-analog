import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FileUp, Sparkles } from 'lucide-react'
import { RULE_META } from '@shared/ruleMeta.js'
import logo from '../assets/logo.svg'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import CountUp from '../reactbits/CountUp/CountUp.jsx'
import DotGrid from '../reactbits/DotGrid/DotGrid.jsx'
import ShinyText from '../reactbits/ShinyText/ShinyText.jsx'
import { Badge, Button, Card, DataTable } from '../components/ui.jsx'
import { useColors } from '../theme/useColors.js'
import { PageHeader, SeverityBadge, StatusBadge } from '../components/common.jsx'
import { fmtRange, fmtStampShort, plural } from '../lib/format.js'

export function EmptyHome() {
  const { startImport } = useApp()
  const nav = useNavigate()
  const { dot, accent } = useColors()
  const go = (kind) => {
    nav('/import')
    startImport(kind)
  }
  return (
    <div className="hero hero--open">
      <div className="hero-bg">
        <DotGrid dotSize={4} gap={22} baseColor={dot} activeColor={accent} shockStrength={3} />
      </div>
      <img src={logo} width={72} height={72} alt="" />
      <p className="hero-title">
        <ShinyText text="No log file imported yet" color="var(--fg)" shineColor="var(--accent)" />
      </p>
      <p className="muted" style={{ maxWidth: 520 }}>
        Give Analog a CSV of security logs. It checks eight patterns of suspicious behaviour, groups
        related alerts together, and explains each one in plain language, all without leaving this
        computer. You can also drop a file anywhere in this window.
      </p>
      <div className="row">
        <Button variant="primary" onClick={() => go('dialog')}>
          <FileUp size={16} />
          Choose a CSV file
        </Button>
        <Button onClick={() => go('sample')}>
          <Sparkles size={16} />
          Try the sample dataset
        </Button>
      </div>
    </div>
  )
}

function Summary({ summary, alerts }) {
  const nav = useNavigate()
  const n = summary.totalAlerts
  const urgent = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  )
  const open = alerts.filter((a) => a.status !== 'resolved').length
  const top = urgent[0]

  if (n === 0) {
    const skipped = summary.skippedRules.length
    return (
      <p className="muted">
        All clear. Nothing in this file matched the {8 - skipped} rules that could be checked.
        {skipped
          ? ` ${plural(skipped, 'rule')} could not run because the columns they need are missing.`
          : ''}
      </p>
    )
  }
  if (open === 0) return <p className="muted">Every alert has been resolved.</p>
  if (top) {
    return (
      <p className="muted">
        {plural(urgent.length, 'critical or high alert')} {urgent.length === 1 ? 'is' : 'are'} still
        new. Start with{' '}
        <Button variant="link" onClick={() => nav(`/alerts/${top.id}`)}>
          {top.title}
        </Button>
        .
      </p>
    )
  }
  return <p className="muted">{plural(open, 'alert')} still open, none of them critical or high.</p>
}

function RuleTable({ summary }) {
  const nav = useNavigate()
  const counts = Object.fromEntries(summary.byRule.map((r) => [r.ruleId, r.n]))
  const skipped = Object.fromEntries(summary.skippedRules.map((s) => [s.rule, s.reason]))

  return (
    <Card title="Rules" description="Alerts found by each of the 8 checks">
      <DataTable
        headless
        label="Rules"
        columns={[
          { id: 'id', label: 'Rule' },
          { id: 'name', label: 'Name' },
          { id: 'severity', label: 'Severity' },
          { id: 'count', label: 'Alerts', right: true }
        ]}
        rows={RULE_META.map((r) => {
          const n = counts[r.id] || 0
          const skip = skipped[r.id]
          return {
            id: r.id,
            onAction: n ? () => nav(`/alerts?rule=${r.id}`) : undefined,
            cells: [
              <span key="i" className="muted">
                {r.id}
              </span>,
              <div key="n" className="wrap-cell">
                <p className={skip ? 'muted' : undefined}>{r.name}</p>
                {skip && <p className="tiny muted">Not evaluated: {skip}</p>}
              </div>,
              <SeverityBadge key="s" severity={r.severity} />,
              skip ? <Badge key="c">Skipped</Badge> : n
            ]
          }
        })}
      />
    </Card>
  )
}

function Queue({ alerts }) {
  const nav = useNavigate()
  const list = alerts.filter((a) => a.status !== 'resolved').slice(0, 7)
  return (
    <Card
      title="Needs attention"
      description="Open alerts, most severe first"
      footer={
        <Button variant="link" onClick={() => nav('/alerts')}>
          All alerts <ArrowRight size={14} />
        </Button>
      }
    >
      {list.length === 0 ? (
        <p className="muted">Nothing is waiting. Resolved alerts stay available under Alerts.</p>
      ) : (
        <DataTable
          headless
          label="Needs attention"
          columns={[
            { id: 'severity', label: 'Severity' },
            { id: 'alert', label: 'Alert' },
            { id: 'status', label: 'Status' }
          ]}
          rows={list.map((a) => ({
            id: a.id,
            onAction: () => nav(`/alerts/${a.id}`),
            cells: [
              <SeverityBadge key="s" severity={a.severity} />,
              <div key="a" className="wrap-cell">
                <p className="strong">{a.title}</p>
                <p className="tiny muted">
                  {a.ruleId} · {a.subject} · {fmtStampShort(a.firstT)} UTC
                </p>
              </div>,
              a.status !== 'new' && <StatusBadge key="t" status={a.status} />
            ]
          }))}
        />
      )}
    </Card>
  )
}

export default function Overview() {
  const { imports, activeId, active, summary, alerts } = useApp()
  const nav = useNavigate()
  const [tl, setTl] = useState(null)

  useEffect(() => {
    if (!activeId) return
    let live = true
    api
      .getTimeline(activeId)
      .then((d) => live && setTl(d))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [
    activeId,
    summary?.totalAlerts,
    summary?.byStatus?.resolved,
    summary?.byStatus?.investigating
  ])

  const stats = useMemo(() => {
    if (!summary) return null
    const crit = summary.bySeverity.critical || 0
    const high = summary.bySeverity.high || 0
    const open = alerts.filter((a) => a.status !== 'resolved').length
    return { crit, high, open }
  }, [summary, alerts])

  if (imports === null) return null
  if (!imports.length || !active) return <EmptyHome />
  if (!summary || !stats) return null

  const figures = [
    { label: 'Events read', values: [summary.totalEvents], help: 'rows in the file' },
    { label: 'Alerts', values: [summary.totalAlerts], help: `${stats.open} still open` },
    { label: 'Critical / high', values: [stats.crit, stats.high], help: 'highest severities' },
    {
      label: 'Incidents',
      values: [summary.incidents],
      help: summary.incidents ? 'related alerts, grouped' : 'no related alerts'
    },
    {
      label: 'Rows rejected',
      values: [active.rejectedCount],
      help: active.rejectedCount ? 'malformed or invalid' : 'every row was usable'
    }
  ]

  return (
    <div className="page">
      <PageHeader
        title="Overview"
        description={`${active.filename} · ${fmtRange(summary.firstT, summary.lastT)} UTC`}
      />
      <Summary summary={summary} alerts={alerts} />

      <div className="cards grid--five">
        {figures.map((f) => (
          <Card key={f.label} small>
            <p className="small muted">{f.label}</p>
            <p className="stat-value">
              {f.values.map((v, i) => (
                <span key={i}>
                  {i > 0 && ' / '}
                  <CountUp to={v} separator="," duration={0.8} />
                </span>
              ))}
            </p>
            <p className="tiny muted">{f.help}</p>
          </Card>
        ))}
      </div>

      <Card
        title="Activity"
        description="Event volume on top, one lane per rule"
        footer={
          <Button variant="link" onClick={() => nav('/timeline')}>
            Open the full timeline <ArrowRight size={14} />
          </Button>
        }
      >
        {tl ? (
          <Timeline data={tl} variant="compact" onSelect={(id) => nav(`/alerts/${id}`)} />
        ) : (
          <div className="skeleton" />
        )}
      </Card>

      <div className="cards grid--half">
        <Queue alerts={alerts} />
        <RuleTable summary={summary} />
      </div>
    </div>
  )
}
