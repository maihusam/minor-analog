// What the screen shows while the first case is being made: lines of the file itself,
// and the ones the rules pointed at.
const MAX_LINES = 60
const MAX_FOUND = 9
const MAX_LENGTH = 220
const RANK = { critical: 0, high: 1, medium: 2, low: 3 }

const clean = (line) =>
  line
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, MAX_LENGTH)

/** Lines from all over the file. The heading line is never one of them. */
export function sampleLines(text) {
  const lines = []
  let last = -1
  for (let i = 0; i < MAX_LINES; i++) {
    const start = text.indexOf('\n', Math.floor((text.length * i) / MAX_LINES)) + 1
    if (!start || start <= last) continue
    last = start
    const end = text.indexOf('\n', start)
    // a broken file can be one endless line: only its start is ever needed
    const line = clean(
      text.slice(start, Math.min(end < 0 ? Infinity : end, start + MAX_LENGTH * 2))
    )
    if (line) lines.push(line)
  }
  return lines
}

const asLine = (e) =>
  clean(
    [
      e.ts.slice(0, 19).replace('T', ' '),
      e.user,
      e.ip,
      e.service,
      e.message,
      e.type,
      e.port,
      e.filePath,
      e.location
    ]
      .map((v) => v ?? '')
      .join(',')
      .replace(/,+$/, '')
  )

/** What the rules found, with one line of evidence for each of the most severe alerts. */
export function foundSummary(events, analysis) {
  const byId = new Map()
  const used = new Set()
  const bySeverity = {}
  for (const a of analysis.alerts) bySeverity[a.severity] = (bySeverity[a.severity] || 0) + 1
  const top = [...analysis.alerts]
    .sort((a, b) => RANK[a.severity] - RANK[b.severity])
    .slice(0, MAX_FOUND)
  const wanted = new Set(top.flatMap((a) => a.eventIds))
  for (const e of events) if (wanted.has(e.id)) byId.set(e.id, e)
  const lines = top.map((a) => {
    // two alerts can share their evidence; each still gets a line of its own if it can
    const id = a.eventIds.find((x) => !used.has(x)) ?? a.eventIds[0]
    used.add(id)
    return { severity: a.severity, text: asLine(byId.get(id)) }
  })
  return { alerts: analysis.alerts.length, bySeverity, skipped: analysis.skipped.length, lines }
}
