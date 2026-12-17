import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FileUp } from 'lucide-react'
import { ProgressBar } from '@/components/base/progress/progress'
import { Heatmap } from '../charts/Heatmap.jsx'
import { RankBars } from '../charts/RankBars.jsx'
import { SeverityDonut } from '../charts/SeverityDonut.jsx'
import { RULE_META } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { Rise } from '../components/motion.jsx'
import { Badge, Button, Card, DataTable, Segment } from '../components/ui.jsx'
import { FileFormat } from '../components/FileFormat.jsx'
import { SeverityBadge } from '../components/common.jsx'
import { hovered } from '../stage/hovered.js'
import { fmtDay, fmtNum, fmtStampShort, plural, SEV } from '../lib/format.js'

export function EmptyHome() {
  const { startImport, canSample } = useApp()
  return (
    <div className="hero" data-stage>
      <div className="hero-head">
        <h1 className="display">Load a log file</h1>
        <p className="lede">
          Analog checks a CSV of security logs for eight patterns of suspicious behaviour and
          explains what it finds. Nothing leaves this computer.
        </p>
        <div className="row hero-actions">
          <Button variant="primary" onClick={() => startImport('dialog')}>
            <FileUp size={16} />
            Choose a CSV file
          </Button>
          {canSample && <Button onClick={() => startImport('sample')}>Use the sample</Button>}
          <FileFormat />
        </div>
        <p className="small muted">You can also drop a file anywhere in this window.</p>
      </div>
    </div>
  )
}

function headline(open, urgent, summary) {
  if (!summary.totalAlerts) return 'No alerts found'
  if (!open) return 'All alerts resolved'
  return urgent ? plural(urgent, 'urgent alert') : plural(open, 'open alert')
}

/** The first screenful: the count, the Earth behind it, and the worst open alerts. */
function Horizon({ summary, active, alerts }) {
  const nav = useNavigate()
  const openAlerts = alerts.filter((a) => a.status !== 'resolved')
  const urgent = openAlerts.filter((a) => SEV[a.severity].rank < 2).length
  const skipped = summary.skippedRules.length
  const days = [...new Set([fmtDay(summary.firstT), fmtDay(summary.lastT)])].join(' to ')
  useEffect(() => () => hovered.set(null), [])

  return (
    <section className="hero" data-stage>
      <div className="flank">
        {Object.keys(SEV).map((level) => {
          const n = openAlerts.filter((a) => a.severity === level).length
          return (
            <button
              key={level}
              type="button"
              className={`figure tone-${level}`}
              disabled={!n}
              onClick={() => nav(`/alerts?severity=${level}`)}
            >
              <strong>{n}</strong>
              <span>
                <span className="sev-dot" aria-hidden="true" />
                {SEV[level].label}
              </span>
            </button>
          )
        })}
      </div>

      <div className="hero-head">
        <h1 className="display">{headline(openAlerts.length, urgent, summary)}</h1>
        <p className="lede">
          {fmtNum(summary.totalEvents)} events in {active.filename}, {days}
        </p>
        {skipped > 0 && (
          <p className="lede">
            {8 - skipped} of 8 rules could run. {plural(skipped, 'rule')} skipped because columns
            are missing.
          </p>
        )}
      </div>

      <dl className="flank flank--right">
        {[
          ['Resolved', `${summary.byStatus.resolved || 0} of ${summary.totalAlerts}`],
          ['Incidents', fmtNum(summary.incidents)],
          ['Rejected rows', fmtNum(active.rejectedCount)]
        ].map(([label, value]) => (
          <div key={label} className="figure">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {openAlerts.length > 0 && (
        <div className="deck">
          {openAlerts.slice(0, 6).map((a) => (
            <button
              key={a.id}
              type="button"
              className="deck-card"
              onPointerEnter={() => hovered.set(a.id)}
              onPointerLeave={() => hovered.set(null)}
              onFocus={() => hovered.set(a.id)}
              onBlur={() => hovered.set(null)}
              onClick={() => nav(`/alerts/${a.id}`)}
            >
              <SeverityBadge severity={a.severity} />
              <span className="deck-title">{a.title}</span>
              <span className="small deck-when">{fmtStampShort(a.firstT)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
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

  if (imports === null) return null
  if (!imports.length || !active) return <EmptyHome />
  if (!summary) return null

  return (
    <>
      <Horizon summary={summary} active={active} alerts={alerts} />
      <div className="sheet page">
        <h2 className="page-title">Inside the file</h2>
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

        <RuleTable summary={summary} />
      </div>
    </>
  )
}
