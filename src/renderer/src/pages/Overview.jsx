import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FileUp, Sparkles } from 'lucide-react'
import { RiAlarmWarningLine, RiFileList3Line, RiFireLine, RiLinksLine } from '@remixicon/react'
import { StatCards } from '@/components/application/dashboard/stat-cards'
import { ProgressBar } from '@/components/base/progress/progress'
import { Heatmap } from '../charts/Heatmap.jsx'
import { RankBars } from '../charts/RankBars.jsx'
import { SeverityDonut } from '../charts/SeverityDonut.jsx'
import { RULE_META } from '@shared/ruleMeta.js'
import logo from '../assets/logo.svg'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { Rise, Skeleton } from '../components/motion.jsx'
import DotGrid from '../reactbits/DotGrid/DotGrid.jsx'
import ShinyText from '../reactbits/ShinyText/ShinyText.jsx'
import { Badge, Button, Card, DataTable, Segment } from '../components/ui.jsx'
import { useColors } from '../theme/useColors.js'
import { PageHeader, SeverityBadge, StatusBadge } from '../components/common.jsx'
import { fmtDay, fmtNum, fmtRange, fmtStampShort, plural } from '../lib/format.js'

export function EmptyHome() {
  const { startImport, canSample } = useApp()
  const { dot, accent, fg } = useColors()
  return (
    <div className="hero hero--open">
      <div className="hero-bg">
        <DotGrid dotSize={4} gap={22} baseColor={dot} activeColor={accent} shockStrength={3} />
      </div>
      <img src={logo} width={72} height={72} alt="" />
      <p className="hero-title">
        <ShinyText text="No log file imported yet" color={fg} shineColor={accent} />
      </p>
      <p className="muted" style={{ maxWidth: 520 }}>
        Give Analog a CSV of security logs. It checks eight patterns of suspicious behaviour, groups
        related alerts together, and explains each one in plain language, all without leaving this
        computer. You can also drop a file anywhere in this window.
      </p>
      <div className="row">
        <Button variant="primary" onClick={() => startImport('dialog')}>
          <FileUp size={16} />
          Choose a CSV file
        </Button>
        {canSample && (
          <Button onClick={() => startImport('sample')}>
            <Sparkles size={16} />
            Try the sample dataset
          </Button>
        )}
      </div>
    </div>
  )
}

/** A note for when the charts have nothing to say: no alerts, or none left open. */
function Summary({ summary, alerts }) {
  if (summary.totalAlerts === 0) {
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
  if (alerts.length && alerts.every((a) => a.status === 'resolved'))
    return <p className="muted">Every alert has been resolved.</p>
  return null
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

function Charts({ stats, summary }) {
  const nav = useNavigate()
  const [who, setWho] = useState('users')
  const [measure, setMeasure] = useState('events')
  const total = summary.totalAlerts
  const resolved = summary.byStatus.resolved || 0

  return (
    <>
      {total > 0 && (
        <div className="cards grid--half">
          <Rise order={1}>
            <Card title="Severity" description="Press a level to see its alerts">
              <SeverityDonut
                counts={summary.bySeverity}
                total={total}
                onPick={(level) => nav(`/alerts?severity=${level}`)}
              />
              <ProgressBar
                label="Triage"
                value={resolved}
                maxValue={total}
                valueLabel={`${resolved} of ${total} resolved`}
              />
            </Card>
          </Rise>
          <Rise order={2}>
            <Card title="Most involved" description="Who appears in the most alerts">
              <Segment
                label="Users or addresses"
                items={[
                  { value: 'users', label: 'Users' },
                  { value: 'ips', label: 'IP addresses' }
                ]}
                value={who}
                onChange={setWho}
              />
              <RankBars
                key={who}
                rows={stats[who]}
                onPick={(value) => nav(`/alerts?entity=${encodeURIComponent(value)}`)}
              />
            </Card>
          </Rise>
        </div>
      )}

      <Rise order={3}>
        <Card title="When it happens" description="By weekday and hour, in UTC">
          <Segment
            label="What to count"
            items={[
              { value: 'events', label: 'All events' },
              { value: 'failed', label: 'Failed logins' }
            ]}
            value={measure}
            onChange={setMeasure}
          />
          <Heatmap key={measure} cells={stats.heat} measure={measure} />
        </Card>
      </Rise>
    </>
  )
}

export default function Overview() {
  const { imports, activeId, active, summary, alerts } = useApp()
  const nav = useNavigate()
  const [tl, setTl] = useState(null)
  const [charts, setCharts] = useState(null)

  useEffect(() => {
    if (!activeId) return
    let live = true
    api
      .getStats(activeId)
      .then((d) => live && setCharts({ ...d, importId: activeId }))
      .catch(() => {})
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
  if (!summary || !stats) return <Skeleton height={140} />

  const days = charts?.importId === activeId ? charts.days : []
  const trend = (key) => ({
    series: days.map((d) => d[key]),
    seriesLabels: days.map((d) => fmtDay(d.t))
  })
  const newUrgent = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  ).length
  const figures = [
    {
      label: 'Events read',
      icon: RiFileList3Line,
      value: fmtNum(summary.totalEvents),
      delta: active.rejectedCount ? `${fmtNum(active.rejectedCount)} rejected` : 'none rejected',
      deltaColor: active.rejectedCount ? 'rose' : 'neutral',
      ...trend('events')
    },
    {
      label: 'Alerts',
      icon: RiAlarmWarningLine,
      value: fmtNum(summary.totalAlerts),
      delta: `${stats.open} open`,
      deltaColor: 'neutral',
      ...trend('alerts')
    },
    {
      label: 'Critical and high',
      icon: RiFireLine,
      value: fmtNum(stats.crit + stats.high),
      delta: `${newUrgent} new`,
      deltaColor: newUrgent ? 'rose' : 'lime',
      ...trend('urgent')
    },
    {
      label: 'Incidents',
      icon: RiLinksLine,
      value: fmtNum(summary.incidents),
      delta: summary.incidents ? 'grouped' : 'none',
      deltaColor: 'neutral',
      ...trend('incidents')
    }
  ]

  return (
    <div className="page">
      <PageHeader
        title="Overview"
        description={`${active.filename} · ${fmtRange(summary.firstT, summary.lastT)} UTC`}
      />
      <Summary summary={summary} alerts={alerts} />

      <Rise order={1}>
        <StatCards variant="sparkline" stats={figures} />
      </Rise>

      {charts?.importId === activeId && <Charts stats={charts} summary={summary} />}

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
