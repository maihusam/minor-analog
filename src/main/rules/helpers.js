import { MAX_EVIDENCE } from '../config.js'

export const byT = (a, b) => a.t - b.t || a.id - b.id

export const MIN = 60000

export function groupBy(list, keyFn) {
  const map = new Map()
  for (const item of list) {
    const key = keyFn(item)
    if (key == null) continue
    const bucket = map.get(key)
    if (bucket) bucket.push(item)
    else map.set(key, [item])
  }
  return map
}

export const hhmmss = (t) => new Date(t).toISOString().slice(11, 19)
export const hhmm = (t) => new Date(t).toISOString().slice(11, 16)

export function span(events) {
  return `${hhmmss(events[0].t)} and ${hhmmss(events[events.length - 1].t)} UTC`
}

export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

export function distinct(events, field) {
  return [...new Set(events.map((e) => e[field]).filter(Boolean))]
}

export function listUpTo(values, max = 3) {
  if (values.length <= max) return values.join(', ')
  return `${values.slice(0, max).join(', ')} and ${values.length - max} more`
}

export function minutesBetween(a, b) {
  const m = Math.round((b - a) / MIN)
  return m < 1 ? 'under a minute' : plural(m, 'minute')
}

/**
 * Builds an alert from the events that triggered it. Evidence is capped; the
 * real count is kept in evidenceTotal.
 */
export function makeAlert({ ruleId, severity, title, summary, subject, events, total }) {
  const sorted = [...events].sort(byT)
  return {
    ruleId,
    severity,
    title,
    summary,
    subject: subject || null,
    eventIds: sorted.slice(0, MAX_EVIDENCE).map((e) => e.id),
    evidenceTotal: total ?? sorted.length,
    firstT: sorted[0].t,
    lastT: sorted[sorted.length - 1].t
  }
}

/**
 * Finds bursts in a time-sorted list. A burst starts where `need` hits (or
 * distinct keys, when keyFn is given) fall inside windowMs, and keeps growing
 * while the next hit arrives within windowMs of the previous one. Each hit is
 * used by at most one burst, so one long attack gives one alert.
 */
export function findBursts(list, windowMs, need, keyFn = null) {
  const bursts = []
  const n = list.length
  let l = 0
  while (l < n) {
    const seen = new Set()
    let found = -1
    for (let r = l; r < n && list[r].t - list[l].t <= windowMs; r++) {
      let hits
      if (keyFn) {
        seen.add(keyFn(list[r]))
        hits = seen.size
      } else {
        hits = r - l + 1
      }
      if (hits >= need) {
        found = r
        break
      }
    }
    if (found >= 0) {
      let end = found
      while (end + 1 < n && list[end + 1].t - list[end].t <= windowMs) end++
      bursts.push(list.slice(l, end + 1))
      l = end + 1
    } else {
      l++
    }
  }
  return bursts
}
