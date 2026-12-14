import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, FileText, Info, RotateCw } from 'lucide-react'
import { RULE_BY_ID } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { SeverityBadge, StatusBadge } from '../components/common.jsx'
import {
  Badge,
  Button,
  Card,
  Check,
  DataTable,
  Notice,
  Segment,
  Spinner
} from '../components/ui.jsx'
import { Textarea } from '@/components/base/textarea/textarea'
import { fmtOffset, fmtRange, fmtStamp, fmtNum, ruleName, STATUS_LABEL } from '../lib/format.js'

const STATUS_ITEMS = ['new', 'investigating', 'resolved'].map((value) => ({
  value,
  label: STATUS_LABEL[value]
}))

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
        <p className="small muted">
          {ai
            ? `${explanation.model} · ${(explanation.durationMs / 1000).toFixed(1)} s`
            : ollama?.running
              ? 'The model was unavailable or its answer was unusable.'
              : 'Ollama is not running.'}
        </p>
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
  return (
    <div className="stack stack--tight">
      {items.map((text, i) => (
        <Check key={`${alertId}-${i}`} checked={done.includes(i)} onChange={() => toggle(i)}>
          {text}
        </Check>
      ))}
    </div>
  )
}

const TYPE_TONE = { LOGIN_FAILED: 'red', LOGIN_SUCCESS: 'green' }

function Evidence({ events, total }) {
  const t0 = events[0]?.t ?? 0
  const detail = (e) => e.filePath || e.message || (e.port != null ? `port ${e.port}` : '')
  return (
    <div className="stack">
      <DataTable
        scroll
        label="Evidence events"
        columns={[
          { id: 'offset', label: 'Offset' },
          { id: 'time', label: 'Time (UTC)' },
          { id: 'user', label: 'User' },
          { id: 'ip', label: 'Client IP' },
          { id: 'type', label: 'Type' },
          { id: 'detail', label: 'Detail' }
        ]}
        rows={events.map((e) => ({
          id: e.id,
          cells: [
            <span key="o" className="muted nowrap">
              {fmtOffset(e.t - t0)}
            </span>,
            <span key="t" className="nowrap">
              {fmtStamp(e.t)}
            </span>,
            e.user || '—',
            e.ip || '—',
            <Badge key="y" tone={TYPE_TONE[e.type] || 'gray'}>
              {e.type}
            </Badge>,
            <span key="d" className="muted truncate clip block" title={detail(e)}>
              {detail(e)}
            </span>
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

  useEffect(() => {
    setText(initial)
    latest.current = initial
    setSaved(null)
  }, [alertId, initial])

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

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <div className="stack stack--tight">
      <Textarea
        aria-label="Analyst notes"
        rows={5}
        value={text}
        onChange={(v) => {
          setText(v)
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

export function AlertDetail({ alertId, refreshKey }) {
  const { alerts, updateAlert, explain } = useApp()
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
    setData(null)
    load()
  }, [load, refreshKey])

  // when a background explanation lands for this alert, pick it up
  useEffect(() => {
    if (explain && (explain.alertId === alertId || explain.done === explain.total)) load()
  }, [explain, alertId, load])

  if (error) return <div className="detail muted">{error}</div>
  if (!data) return null
  const { alert, events, explanation, related } = data
  const rule = RULE_BY_ID[alert.ruleId]
  // the shared list is updated first, so the keyboard shortcuts show up here too
  const status = alerts.find((a) => a.id === alert.id)?.status ?? alert.status

  return (
    <div key={alertId} className="detail">
      <div className="stack">
        <div className="row row--tight">
          <SeverityBadge severity={alert.severity} />
          <StatusBadge status={status} />
          <span className="small muted">
            {alert.ruleId} · {ruleName(alert.ruleId)}
          </span>
        </div>
        <h2 style={{ fontSize: 20 }}>{alert.title}</h2>
        <div className="row wrap small muted">
          <span>{fmtRange(alert.firstT, alert.lastT)} UTC</span>
          {alert.subject && <span>Subject: {alert.subject}</span>}
          <span>
            {fmtNum(alert.evidenceTotal)} {alert.evidenceTotal === 1 ? 'event' : 'events'}
          </span>
        </div>
      </div>

      <div className="row">
        <span className="small strong">Status</span>
        <Segment
          label="Status"
          items={STATUS_ITEMS}
          value={status}
          onChange={(v) => updateAlert(alert.id, { status: v }).then(load)}
        />
        <span className="tiny muted">Shortcuts 1 / 2 / 3</span>
      </div>

      {alert.incident != null && (
        <Notice icon={Info} title={`Part of incident ${alert.incident}`}>
          These alerts share evidence or the same subject close in time:
          <div className="row wrap" style={{ marginTop: 8 }}>
            {related.map((r) => (
              <Button key={r.id} size="sm" onClick={() => nav(`/alerts/${r.id}`)}>
                {r.ruleId}
                <StatusBadge status={r.status} />
              </Button>
            ))}
          </div>
        </Notice>
      )}

      <Card title="What the rule saw">
        <p>{alert.summary}</p>
      </Card>

      <Card title="Why it may matter">
        <Explanation alertId={alert.id} explanation={explanation} onChanged={load} />
      </Card>

      <Card title="What to verify next">
        <Checklist alertId={alert.id} items={rule?.verify ?? []} />
      </Card>

      <Card title="Evidence">
        <Evidence events={events} total={alert.evidenceTotal} />
      </Card>

      <Card title="Your notes">
        <Notes alertId={alert.id} initial={alert.note} />
      </Card>
    </div>
  )
}
