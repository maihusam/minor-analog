// "Is this normal?": the open alert beside what is usual in the same file.
// Everything here is counted from the log (src/main/normal.js); no model is involved.
import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { plural } from '../lib/format.js'
import { Rise, Skeleton } from './motion.jsx'
import { Card } from './ui.jsx'

const list = (words) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`

function verdict(facts) {
  const odd = facts.filter((f) => f.odd)
  const names = list(odd.map((f) => f.label.toLowerCase()))
  if (!odd.length)
    return {
      title: 'Nothing unusual in these checks',
      text: 'The rule still matched, so read the evidence before closing it.'
    }
  return {
    title: `${odd.length === facts.length ? 'No,' : 'Not entirely,'} ${odd.length} of ${facts.length} checks ${
      odd.length === 1 ? 'is' : 'are'
    } unusual`,
    text: `Unusual ${names}.`
  }
}

const HOURS_TITLE = {
  user: 'When this user is active',
  everyone: 'When everyone else is active',
  file: 'When this file is busy'
}

function Hours({ hours, alertHours, scope }) {
  const total = hours.map((n, i) => n + alertHours[i])
  const top = Math.max(...total, 1)
  const at = alertHours.flatMap((n, i) => (n ? [i] : []))
  const inAlert = alertHours.reduce((a, b) => a + b, 0)
  const clock = (h) => `${String(h).padStart(2, '0')}:00`
  return (
    <Card title={HOURS_TITLE[scope]} description="Events by hour of the day, in UTC">
      <div
        className="hours"
        role="img"
        aria-label={`Busiest at ${clock(hours.indexOf(Math.max(...hours)))}. This alert was at ${list(at.map(clock))}.`}
      >
        {total.map((n, i) => (
          <span
            key={i}
            className="hour"
            data-alert={alertHours[i] > 0 || undefined}
            title={`${clock(i)}, ${plural(n, 'event')}${
              alertHours[i] ? `, ${alertHours[i].toLocaleString('en-US')} in this alert` : ''
            }`}
          >
            {alertHours[i] > 0 && (
              <span className="hour-alert" style={{ height: `${(alertHours[i] / top) * 100}%` }} />
            )}
            <span className="hour-usual" style={{ height: `${(hours[i] / top) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="hours-axis tiny muted" aria-hidden="true">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
      <p className="small hours-key">
        <span aria-hidden="true" />
        This alert: {plural(inAlert, 'event')}
      </p>
    </Card>
  )
}

/** Mount with `key={alertId}`, so nothing carries over from the previous alert. */
export function AlertContext({ alertId, severity }) {
  const [data, setData] = useState(null)

  useEffect(() => {
    let live = true
    api
      .getNormal(alertId)
      .then((d) => live && setData(d))
      .catch(() => live && setData({ failed: true }))
    return () => {
      live = false
    }
  }, [alertId])

  if (!data) return <Skeleton rows={2} height={220} />
  if (data.failed) return null

  const { scope, name, own, enough, facts, hours, alertHours } = data
  if (!enough)
    return (
      <Card title="Is this normal?">
        <p className="muted">
          This file has too few other events to say what is usual, so nothing is compared.
        </p>
      </Card>
    )

  const result = verdict(facts)
  return (
    <div className={`stack tone-${severity}`}>
      <Rise>
        <Card title={scope === 'file' ? 'Is this normal?' : `Is this normal for ${name}?`}>
          <div className="verdict" data-odd={facts.some((f) => f.odd) || undefined}>
            <p className="verdict-title">{result.title}</p>
            <p className="small">{result.text}</p>
          </div>
          {scope === 'everyone' && (
            <p className="small muted compare-note">
              {name} has {own ? `only ${plural(own, 'other event')}` : 'no other events'}, so this
              compares with everyone else in the file.
            </p>
          )}
          <table className="compare">
            <thead>
              <tr>
                <th>
                  <span className="sr-only">Check</span>
                </th>
                <th>Usually</th>
                <th>This alert</th>
              </tr>
            </thead>
            <tbody>
              {facts.map((f) => (
                <tr key={f.label}>
                  <th scope="row">{f.label}</th>
                  <td>
                    <p className="strong">{f.usual}</p>
                    <p className="small muted">{f.usualNote}</p>
                  </td>
                  <td data-odd={f.odd || undefined}>
                    <p className="strong">{f.now}</p>
                    <p className="small muted">{f.nowNote}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Rise>
      <Rise order={1}>
        <Hours hours={hours} alertHours={alertHours} scope={scope} />
      </Rise>
    </div>
  )
}
