import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Check as Tick, FileText, RotateCw } from 'lucide-react'
import { RULE_BY_ID } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { SeverityBadge } from '../components/common.jsx'
import { Badge, Button, Card, Check, DataTable, Spinner } from '../components/ui.jsx'
import { Rise, Skeleton } from '../components/motion.jsx'
import { Textarea } from '@/components/base/textarea/textarea'
import {
  fmtOffset,
  fmtRange,
  fmtStamp,
  fmtStampShort,
  fmtNum,
  ruleName,
  SEV,
  STATUS_LABEL
} from '../lib/format.js'

const STEPS = ['new', 'investigating', 'resolved']

// what can be done from each status; the last one is the usual next step
const ACTIONS = {
  new: [
    { to: 'resolved', label: 'Resolve' },
    { to: 'investigating', label: 'Start investigating', main: true }
  ],
  investigating: [
    { to: 'new', label: 'Back to new' },
    { to: 'resolved', label: 'Mark resolved', main: true }
  ],
  resolved: [{ to: 'investigating', label: 'Reopen' }]
}

/** How far the alert has come, and buttons that say what they will do. */
function StatusBar({ status, onChange }) {
  const at = STEPS.indexOf(status)
  // the buttons swap in place, so a double click must not press the next one too
  const since = useRef(0)
  useEffect(() => {
    since.current = Date.now()
  }, [status])

  return (
    <div className="status-bar">
      <ol className="steps" aria-label="Status">
        {STEPS.map((step, i) => {
          const done = i < at || status === 'resolved'
          return (
            <li
              key={step}
              className="step"
              data-reached={i <= at || undefined}
              aria-current={i === at ? 'step' : undefined}
            >
              <span className="step-dot" aria-hidden="true">
                {done && <Tick size={11} strokeWidth={3.5} />}
              </span>
              {STATUS_LABEL[step]}
            </li>
          )
        })}
      </ol>
      <div className="status-actions">
        {ACTIONS[status].map((action, i, all) => (
          <Button
            key={all.length - i}
            size="sm"
            variant={action.main ? 'primary' : 'secondary'}
            onClick={() => Date.now() - since.current > 400 && onChange(action.to)}
          >
            {action.label}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** A user or IP address: pressing it lists every alert that involves it. */
function Entity({ value }) {
  const nav = useNavigate()
  if (!value) return '—'
  return (
    <button
      type="button"
      className="entity"
      title={`Show every alert involving ${value}`}
      onClick={() => nav(`/alerts?entity=${encodeURIComponent(value)}`)}
    >
      {value}
    </button>
  )
}

function Explanation({ alertId, explanation, onChanged }) {
  const { ollama, toast, explain } = useApp()
  const [busy, setBusy] = useState(false)
  const pending = !explanation && !!explain

  const retry = async () => {
    setBusy(true)
    try {
      await api.retryExplain(alertId)
      onChanged()
    } catch (err) {
      toast({ title: 'No new explanation', body: err.message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const ai = explanation?.source === 'llm'
  const canRetry = ollama?.running && ollama?.modelInstalled

  if (!explanation) {
    return (
      <div className="row muted">
        {pending && <Spinner />}
        <p>{pending ? 'Writing an explanation…' : 'No explanation yet.'}</p>
      </div>
    )
  }

  return (
    <div className="stack">
      <p>{explanation.text}</p>
      <div className="row wrap">
        <Badge tone={ai ? 'blue' : 'gray'}>
          {ai ? <Bot size={12} /> : <FileText size={12} />}
          {ai ? 'AI-generated · advisory' : 'Standard description'}
        </Badge>
        {ai && (
          <p className="small muted">
            {explanation.model} · {(explanation.durationMs / 1000).toFixed(1)} s
          </p>
        )}
        {canRetry && (
          <Button size="sm" className="push" onClick={retry} disabled={busy}>
            {busy ? <Spinner /> : <RotateCw size={12} />}
            {ai ? 'Rewrite' : 'Ask the model'}
          </Button>
        )}
      </div>
    </div>
  )
}

function Checklist({ alertId, items }) {
  const key = `lg-check-${alertId}`
  const [done, setDone] = useState([])
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(key) || '[]'))
    } catch {
      setDone([])
    }
  }, [key])
  const toggle = (i) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]
    setDone(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* optional convenience only */
    }
  }
  const share = items.length ? done.length / items.length : 0
  return (
    <div className="stack stack--tight">
      <div className="progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${share})` }} />
      </div>
      {items.map((text, i) => (
        <Check key={`${alertId}-${i}`} checked={done.includes(i)} onChange={() => toggle(i)}>
          {text}
        </Check>
      ))}
    </div>
  )
}

/** Everything the log says about an event that has no column of its own. */
function EventDetail({ event }) {
  const message = event.message || ''
  const extra = [
    event.filePath && !message.includes(event.filePath) && event.filePath,
    event.port != null && !message.includes(String(event.port)) && `Port ${event.port}`,
    event.location !== 'Unknown' && event.location
  ].filter(Boolean)
  return (
    <div className="evidence-detail">
      {message && <p>{message}</p>}
      {extra.map((text) => (
        <p key={text} className="small muted">
          {text}
        </p>
      ))}
    </div>
  )
}

function Evidence({ events, total }) {
  const t0 = events[0]?.t ?? 0
  return (
    <div className="stack">
      <DataTable
        scroll
        label="Evidence events"
        columns={[
          { id: 'time', label: 'Time (UTC)' },
          { id: 'who', label: 'User and IP' },
          { id: 'type', label: 'Type' },
          { id: 'detail', label: 'Detail' }
        ]}
        rows={events.map((e) => ({
          id: e.id,
          cells: [
            <div key="t" className="nowrap">
              <p>{fmtStamp(e.t)}</p>
              <p className="small muted">{fmtOffset(e.t - t0)}</p>
            </div>,
            <div key="w" className="nowrap">
              <p>
                <Entity value={e.user} />
              </p>
              <p>
                <Entity value={e.ip} />
              </p>
            </div>,
            <Badge key="y">{e.type}</Badge>,
            <EventDetail key="d" event={e} />
          ]
        }))}
      />
      {total > events.length && (
        <p className="small muted">
          Showing the first {events.length} of {fmtNum(total)} events.
        </p>
      )}
    </div>
  )
}

function Notes({ alertId, initial }) {
  const { updateAlert } = useApp()
  const [text, setText] = useState(initial)
  const [saved, setSaved] = useState(null) // null | 'saving' | 'saved'
  const timer = useRef(null)
  const latest = useRef(initial)
  const typed = useRef(initial)

  const flush = useCallback(
    async (value) => {
      if (value === latest.current) return
      latest.current = value
      setSaved('saving')
      await updateAlert(alertId, { note: value })
      setSaved('saved')
    },
    [alertId, updateAlert]
  )

  // moving to another alert before the pause ends must not lose what was typed
  const flushRef = useRef(flush)
  useEffect(() => {
    flushRef.current = flush
  })
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      flushRef.current(typed.current)
    },
    []
  )

  return (
    <div className="stack stack--tight">
      <Textarea
        aria-label="Analyst notes"
        rows={5}
        value={text}
        onChange={(v) => {
          setText(v)
          typed.current = v
          clearTimeout(timer.current)
          timer.current = setTimeout(() => flush(v), 700)
        }}
        onBlur={() => {
          clearTimeout(timer.current)
          flush(text)
        }}
        placeholder="What did you find? Who did you ask? Notes stay with the case and appear in the exported report."
      />
      <p className="small muted" style={{ textAlign: 'right', minHeight: 20 }}>
        {saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'Saved' : ''}
      </p>
    </div>
  )
}

/** Mount with `key={alertId}`, so nothing carries over from the previous alert. */
export function AlertDetail({ alertId, onStatus }) {
  const { alerts, changeStatus, explain } = useApp()
  const nav = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setData(await api.getAlert(alertId))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [alertId])

  useEffect(() => {
    load()
  }, [load])

  // when a background explanation lands for this alert, pick it up
  useEffect(() => {
    if (explain && (explain.alertId === alertId || explain.done === explain.total)) load()
  }, [explain, alertId, load])

  if (error) return <div className="detail muted">{error}</div>
  if (!data) return <Skeleton className="detail" />
  const { alert, events, explanation, related } = data
  const rule = RULE_BY_ID[alert.ruleId]
  // the shared list is updated first, so the keyboard shortcuts show up here too
  const status = alerts.find((a) => a.id === alert.id)?.status ?? alert.status
  const setStatus = onStatus || ((next) => changeStatus({ ...alert, status }, next))

  return (
    <div className="detail">
      <header className={`detail-head tone-${alert.severity}`}>
        <div className="row row--tight">
          <SeverityBadge severity={alert.severity} />
          <span className="small muted">
            {alert.ruleId} · {ruleName(alert.ruleId)}
          </span>
        </div>
        <h2 className="detail-title">{alert.title}</h2>
        <div className="row wrap small muted">
          <span>{fmtRange(alert.firstT, alert.lastT)} UTC</span>
          {alert.subject && (
            <span>
              Subject: <Entity value={alert.subject} />
            </span>
          )}
          <span>
            {fmtNum(alert.evidenceTotal)} {alert.evidenceTotal === 1 ? 'event' : 'events'}
          </span>
        </div>
        <StatusBar status={status} onChange={setStatus} />
      </header>

      <Rise>
        <Card title="What happened">
          <p>{alert.summary}</p>
          <div className="divider" />
          <p className="small strong">Why it may matter</p>
          <Explanation alertId={alert.id} explanation={explanation} onChanged={load} />
        </Card>
      </Rise>

      <Rise order={1}>
        <Card title="Evidence" description="Press a user or IP to see everything it touched">
          <Evidence events={events} total={alert.evidenceTotal} />
        </Card>
      </Rise>

      {alert.incident != null && (
        <Rise order={2}>
          <Card
            title={`Part of incident ${alert.incident}`}
            description="Same evidence, or the same subject close in time"
          >
            <ul className="related">
              {related.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={`related-item tone-${r.severity}`}
                    onClick={() => nav(`/alerts/${r.id}`)}
                  >
                    <span className="sev-dot" role="img" aria-label={SEV[r.severity].label} />
                    <span className="related-title">{r.title}</span>
                    <span className="small muted nowrap">{fmtStampShort(r.firstT)}</span>
                    <span className="small muted nowrap">{STATUS_LABEL[r.status]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Rise>
      )}

      <Rise order={3}>
        <Card title="What to verify next">
          <Checklist alertId={alert.id} items={rule?.verify ?? []} />
        </Card>
      </Rise>

      <Rise order={4}>
        <Card title="Your notes">
          <Notes alertId={alert.id} initial={alert.note} />
        </Card>
      </Rise>
    </div>
  )
}
