import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { hhmm, makeAlert, MIN, plural } from './helpers.js'

export const meta = RULE_BY_ID.R4

const MIN_SAMPLES = 10 // active minutes an hour of day needs before it gets its own baseline

function median(values) {
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function mostCommon(events, field) {
  const counts = new Map()
  for (const e of events) {
    if (e[field]) counts.set(e[field], (counts.get(e[field]) || 0) + 1)
  }
  let best = null
  for (const [k, n] of counts) if (!best || n > best[1]) best = [k, n]
  return best ? best[0] : null
}

const hourOfDay = (minute) => Math.floor((minute % 1440) / 60)

/** Given events per minute, returns a function: minute -> the typical count at that hour. */
export function typicalPerMinute(perMinute) {
  const overall = median([...perMinute.values()])
  const byHour = Array.from({ length: 24 }, () => [])
  for (const [m, n] of perMinute) byHour[hourOfDay(m)].push(n)
  const baseline = byHour.map((list) => (list.length >= MIN_SAMPLES ? median(list) : overall))
  return (m) => baseline[hourOfDay(m)]
}

/**
 * R4: a minute whose event count is far above the typical active minute *for
 * that hour of day*, so a normal busy afternoon is not mistaken for a spike.
 * Hours with too little data fall back to the median of the whole file.
 */
export function run(events, cfg) {
  const { multiplier, minBaseline } = cfg.R4
  const perMinute = new Map()
  for (const e of events) {
    const m = Math.floor(e.t / MIN)
    perMinute.set(m, (perMinute.get(m) || 0) + 1)
  }
  if (!perMinute.size) return []

  const baseFor = typicalPerMinute(perMinute)

  const spikeMinutes = [...perMinute.keys()]
    .filter((m) => perMinute.get(m) > multiplier * Math.max(baseFor(m), minBaseline))
    .sort((a, b) => a - b)
  if (!spikeMinutes.length) return []

  // Adjacent spike minutes belong to the same incident.
  const groups = []
  for (const m of spikeMinutes) {
    const last = groups[groups.length - 1]
    if (last && m - last[last.length - 1] <= 1) last.push(m)
    else groups.push([m])
  }

  const groupOf = new Map()
  const byGroup = groups.map(() => [])
  groups.forEach((g, i) => g.forEach((m) => groupOf.set(m, i)))
  for (const e of events) {
    const i = groupOf.get(Math.floor(e.t / MIN))
    if (i !== undefined) byGroup[i].push(e)
  }

  return groups.map((g, i) => {
    const evs = byGroup[i]
    const total = evs.length
    const top = mostCommon(evs, 'service') || mostCommon(evs, 'ip')
    const typical = baseFor(g[0])
    const ratio = Math.round(total / g.length / Math.max(typical, 1))
    const first = g[0] * MIN
    return makeAlert({
      ruleId: meta.id,
      severity: meta.severity,
      title: `Log volume spike at ${hhmm(first)} UTC`,
      summary: `${total} events in ${plural(g.length, 'minute')} starting ${hhmm(
        first
      )} UTC, about ${ratio}x the usual rate for that hour (typical minute: ${typical}).${top ? ` Mostly from ${top}.` : ''}`,
      subject: top || 'log volume',
      events: evs,
      total
    })
  })
}
