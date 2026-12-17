// "Is this normal?": compares an alert with the rest of the same file.
// Plain counting, no model. Events that belong to any alert are left out of what is
// called usual, so an attack can never make itself look normal.
import { MAX_EVIDENCE, MIN_USUAL_EVENTS } from './config.js'
import { typicalPerMinute } from './rules/r4.js'

const HOUR = 3600000
const MINUTE = 60000
// Only the first events of a large alert are stored as its evidence. The rest are found
// by its subject and time span (a volume spike is everything in its minutes).
const SPAN = (a) => `e.import_id = ${a}.import_id AND e.t BETWEEN ${a}.first_t AND ${a}.last_t
  AND (${a}.rule_id = 'R4' OR e.user = ${a}.subject OR e.ip = ${a}.subject)`
const LARGE = `WITH large AS MATERIALIZED (
  SELECT * FROM alerts WHERE import_id = ? AND evidence_total > ${MAX_EVIDENCE})`
const USUAL = `NOT EXISTS (SELECT 1 FROM alert_events x WHERE x.event_id = e.id)
  AND NOT EXISTS (SELECT 1 FROM large WHERE ${SPAN('large')})`
const HOUR_OF_DAY = `CAST(e.t / ${HOUR} AS INTEGER) % 24`

const num = (n) => n.toLocaleString('en-US')
const many = (n, word, words = `${word}s`) => `${num(n)} ${n === 1 ? word : words}`
const clock = (hour) => `${String(hour % 24).padStart(2, '0')}:00`
const known = (v) => (v && !/^(unknown|n\/a|-)$/i.test(v) ? v : null)
const hourOf = (t) => Math.floor(t / HOUR) % 24

/** Totals per value of one column, largest first. */
function tally(rows, pick) {
  const counts = new Map()
  for (const r of rows) {
    const key = pick(r)
    if (key != null) counts.set(key, (counts.get(key) || 0) + r.n)
  }
  return [...counts].sort((a, b) => b[1] - a[1])
}

function hoursOf(rows) {
  const hours = Array(24).fill(0)
  for (const r of rows) hours[r.hour] += r.n
  return hours
}

/** The shortest stretch of the day, past midnight if need be, with 90% of the events. */
export function usualHours(hours) {
  const total = hours.reduce((a, b) => a + b, 0)
  if (!total) return null
  for (let length = 1; length <= 24; length++) {
    let best = null
    for (let from = 0; from < 24; from++) {
      let sum = 0
      for (let i = 0; i < length; i++) sum += hours[(from + i) % 24]
      if (sum >= total * 0.9 && (!best || sum > best.sum)) best = { from, length, sum }
    }
    if (best) return { from: best.from, length: best.length }
  }
  return null
}

function timeFact(alert, hours) {
  const span = usualHours(hours)
  if (!span) return null
  const hour = hourOf(alert.first_t)
  const always = span.length >= 20
  const inside = always || (hour - span.from + 24) % 24 < span.length
  return {
    label: 'Time',
    usual: always ? 'Any time of day' : `${clock(span.from)} to ${clock(span.from + span.length)}`,
    usualNote: `busiest at ${clock(hours.indexOf(Math.max(...hours)))}`,
    now: new Date(alert.first_t).toISOString().slice(11, 16),
    nowNote: inside ? 'within usual hours' : 'outside usual hours',
    odd: !inside
  }
}

/** One column of the evidence against the same column in the other events. */
function valueFact({ label, noun, nouns, usual, usualText, seen, total, everyone }) {
  if (!seen.length || !usual.length) return null
  const before = new Map(usual)
  const fresh = seen.filter((v) => !before.has(v))
  const several = fresh.length > 1
  const shown = fresh[0] ?? seen[0]
  return {
    label,
    usual: usualText ?? usual[0][0],
    usualNote: usualText
      ? 'in the rest of this file'
      : `${num(usual[0][1])} of ${many(total, 'other event')}`,
    now: several ? `${fresh.length} new ${nouns}` : shown,
    nowNote: several
      ? `of ${seen.length} in this alert`
      : fresh.length
        ? everyone
          ? 'used by nobody else'
          : `new ${noun} for this user`
        : `also in ${many(before.get(shown), 'other event')}`,
    odd: fresh.length > 0
  }
}

function forUser(q, alert, evidence) {
  const read = (who, args) =>
    q(
      `${LARGE} SELECT e.ip, e.location, ${HOUR_OF_DAY} AS hour, COUNT(*) AS n FROM events e
       WHERE e.import_id = ? AND ${who} AND ${USUAL} GROUP BY e.ip, e.location, hour`
    ).all(alert.import_id, alert.import_id, ...args)
  const sum = (list) => list.reduce((n, r) => n + r.n, 0)

  let rows = read('e.user = ?', [alert.subject])
  const own = sum(rows)
  // an account with hardly any history is compared with everybody else instead
  const everyone = own < MIN_USUAL_EVENTS
  if (everyone) {
    // the few events of the account itself are taken out again
    const mine = new Map(rows.map((r) => [`${r.ip}|${r.location}|${r.hour}`, r.n]))
    rows = once(q, alert.import_id, 'users', () => read('e.user IS NOT NULL', []))
      .map((r) => ({ ...r, n: r.n - (mine.get(`${r.ip}|${r.location}|${r.hour}`) || 0) }))
      .filter((r) => r.n > 0)
  }
  const total = sum(rows)
  const hours = hoursOf(rows)

  const column = (label, noun, nouns, key) => {
    const usual = tally(rows, (r) => known(r[key]))
    return valueFact({
      label,
      noun,
      nouns,
      total,
      everyone,
      usual,
      usualText:
        everyone && usual.length > 1 ? many(usual.length, `other ${noun}`, `other ${nouns}`) : null,
      seen: tally(evidence, (r) => known(r[key])).map(([v]) => v)
    })
  }
  const facts = [
    column('Place', 'place', 'places', 'location'),
    column('Address', 'address', 'addresses', 'ip')
  ]
  if (alert.rule_id === 'R7') {
    const usual = q(
      `${LARGE} SELECT e.file_path AS value, COUNT(*) AS n FROM events e
       WHERE e.import_id = ? AND e.file_path IS NOT NULL AND (? OR e.user = ?) AND ${USUAL}
       GROUP BY e.file_path`
    ).all(alert.import_id, alert.import_id, everyone ? 1 : 0, alert.subject)
    const files = tally(usual, (r) => known(r.value))
    facts.push(
      valueFact({
        label: 'File',
        noun: 'file',
        nouns: 'files',
        total: sum(usual),
        everyone,
        usual: files,
        usualText: files.length > 1 ? many(files.length, 'other file') : null,
        seen: tally(evidence, (r) => known(r.file_path)).map(([v]) => v)
      })
    )
  }
  facts.push(timeFact(alert, hours))
  return { scope: everyone ? 'everyone' : 'user', name: alert.subject, own, total, hours, facts }
}

const isPrivate = (ip) =>
  /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:)/i.test(ip)

function portScan(q, alert, rows, evidence) {
  const ip = alert.subject
  const sources = tally(rows, (r) => r.ip)
  const all = sources.reduce((sum, [, n]) => sum + n, 0)
  const inside = sources.reduce((sum, [v, n]) => sum + (isPrivate(v) ? n : 0), 0)
  const elsewhere = new Map(sources).get(ip) || 0
  const ports = new Set(evidence.map((r) => r.port).filter((p) => p != null)).size
  const perMinute = once(
    q,
    alert.import_id,
    'ports',
    () =>
      q(
        `${LARGE} SELECT AVG(ports) AS ports FROM (SELECT COUNT(DISTINCT e.port) AS ports FROM events e
     WHERE e.import_id = ? AND e.port IS NOT NULL AND ${USUAL}
     GROUP BY e.ip, CAST(e.t / ${MINUTE} AS INTEGER))`
      ).get(alert.import_id, alert.import_id).ports
  )
  const minutes = Math.max(1, Math.ceil((alert.last_t - alert.first_t) / MINUTE))
  const share = all ? Math.round((inside / all) * 100) : 0
  return [
    perMinute && {
      label: 'Ports',
      usual: `About ${Math.round(perMinute)} a minute`,
      usualNote: 'for other addresses',
      now: `${ports} in ${minutes} min`,
      nowNote: 'from one address',
      odd: ports / minutes >= perMinute * 2
    },
    all > 0 && {
      label: 'Source',
      usual: share >= 50 ? 'Internal addresses' : 'Outside addresses',
      usualNote: `${share >= 50 ? share : 100 - share}% of other events`,
      now: isPrivate(ip) ? 'Internal address' : 'Outside address',
      nowNote: elsewhere ? `also in ${many(elsewhere, 'other event')}` : 'seen nowhere else',
      odd: !elsewhere || (share >= 90 && !isPrivate(ip))
    }
  ]
}

function volume(q, alert, rows, evidence) {
  const perMinute = new Map(
    q(
      `SELECT CAST(t / ${MINUTE} AS INTEGER) AS m, COUNT(*) AS n FROM events
       WHERE import_id = ? GROUP BY m`
    )
      .all(alert.import_id)
      .map((r) => [r.m, r.n])
  )
  const first = Math.floor(alert.first_t / MINUTE)
  const last = Math.floor(alert.last_t / MINUTE)
  const typical = typicalPerMinute(perMinute)(first)
  const now = Math.round(alert.evidence_total / (last - first + 1))
  const services = tally(rows, (r) => known(r.service))
  const all = rows.reduce((sum, r) => sum + r.n, 0)
  const before = new Map(services).get(alert.subject) || 0
  const part = tally(evidence, (r) => known(r.service)).find(([v]) => v === alert.subject)
  const spike = evidence.reduce((sum, r) => sum + r.n, 0)
  const percent = (n, of) => `${Math.round((n / of) * 100)}%`
  return [
    {
      label: 'Volume',
      usual: `${num(typical)} a minute`,
      usualNote: 'typical for that hour',
      now: `${num(now)} a minute`,
      nowNote: `${Math.round(now / Math.max(typical, 1))} times as many`,
      odd: true // this is what the rule measured
    },
    part &&
      services.length > 0 && {
        label: 'Source',
        usual: services[0][0],
        usualNote: `${percent(services[0][1], all)} of other events`,
        now: alert.subject,
        nowNote: before ? `${percent(part[1], spike)} of the spike` : 'seen nowhere else',
        odd: !before || part[1] / spike > (before / all) * 3
      }
  ]
}

function restart(q, alert, evidence) {
  const planned = q(
    `SELECT ${HOUR_OF_DAY} AS hour, COUNT(*) AS n FROM events e
     WHERE e.import_id = ? AND e.event_type = 'SHUTDOWN_GRACEFUL' GROUP BY hour ORDER BY n DESC`
  ).all(alert.import_id)
  const count = planned.reduce((sum, r) => sum + r.n, 0)
  const down = evidence.some((r) => r.event_type === 'RESTART') && alert.last_t > alert.first_t
  return [
    {
      label: 'Shutdown',
      usual: count ? 'Planned' : 'No shutdowns',
      usualNote: count
        ? `${many(count, 'planned shutdown')} in this file`
        : 'elsewhere in this file',
      now: 'Not planned',
      nowNote: down
        ? `back after ${Math.round((alert.last_t - alert.first_t) / MINUTE)} min`
        : 'no restart recorded',
      odd: true // this is what the rule measured
    }
  ]
}

function forFile(q, alert, evidence) {
  const rows = once(q, alert.import_id, 'file', () =>
    q(
      `${LARGE} SELECT e.ip, e.service, ${HOUR_OF_DAY} AS hour, COUNT(*) AS n FROM events e
     WHERE e.import_id = ? AND ${USUAL} GROUP BY e.ip, e.service, hour`
    ).all(alert.import_id, alert.import_id)
  )
  const hours = hoursOf(rows)
  const own = {
    R3: () => portScan(q, alert, rows, evidence),
    R4: () => volume(q, alert, rows, evidence),
    R8: () => restart(q, alert, evidence)
  }[alert.rule_id]
  return {
    scope: 'file',
    name: alert.rule_id === 'R3' ? alert.subject : null,
    total: rows.reduce((sum, r) => sum + r.n, 0),
    hours,
    facts: [...(own ? own() : []), timeFact(alert, hours)]
  }
}

// File-wide figures are slow on very large files and never change after an import, so the
// ones of the latest file are kept.
const cache = new WeakMap()
function once(q, importId, name, read) {
  let kept = cache.get(q)
  if (kept?.importId !== importId) cache.set(q, (kept = { importId, values: new Map() }))
  if (!kept.values.has(name)) kept.values.set(name, read())
  return kept.values.get(name)
}

const ABOUT_A_USER = new Set(['R1', 'R2', 'R5', 'R6', 'R7'])

/** `q` prepares a statement; `alert` is a row of the alerts table. */
export function describeNormal(q, alert) {
  const large = alert.evidence_total > MAX_EVIDENCE
  const evidence = q(
    `SELECT e.ip, e.location, e.service, e.port, e.file_path, e.event_type,
            ${HOUR_OF_DAY} AS hour, COUNT(*) AS n
     FROM ${
       large
         ? `alerts a JOIN events e ON ${SPAN('a')} WHERE a.id = ?`
         : 'alert_events ae JOIN events e ON e.id = ae.event_id WHERE ae.alert_id = ?'
     }
     GROUP BY e.ip, e.location, e.service, e.port, e.file_path, e.event_type, hour
     ORDER BY MIN(e.t)`
  ).all(alert.id)
  const found = (ABOUT_A_USER.has(alert.rule_id) ? forUser : forFile)(q, alert, evidence)
  const enough = found.total >= MIN_USUAL_EVENTS
  return {
    ...found,
    enough,
    // with too little to go on, nothing is called usual or unusual
    facts: found.facts.filter(Boolean).map((f) => (enough ? f : { ...f, odd: null })),
    alertHours: hoursOf(evidence)
  }
}
