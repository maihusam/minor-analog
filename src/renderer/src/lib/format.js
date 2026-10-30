import { RULE_BY_ID } from '@shared/ruleMeta.js'

// All times are shown in UTC because the logs carry no zone of their own.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const p2 = (n) => String(n).padStart(2, '0')

export const fmtNum = (n) => (n == null ? '-' : Number(n).toLocaleString('en-US'))

export function fmtDay(t) {
  const d = new Date(t)
  return `${p2(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]}`
}
export function fmtClock(t, seconds = false) {
  const d = new Date(t)
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${seconds ? ':' + p2(d.getUTCSeconds()) : ''}`
}
export const fmtStamp = (t) => `${fmtDay(t)} ${fmtClock(t, true)}`
export const fmtStampShort = (t) => `${fmtDay(t)} · ${fmtClock(t)}`

export function fmtImported(iso) {
  const t = Date.parse(iso)
  return `${fmtDay(t)} ${new Date(t).getUTCFullYear()}, ${fmtClock(t)}`
}

export function fmtRange(a, b) {
  if (a == null) return ''
  return `${fmtDay(a)} ${fmtClock(a)} → ${fmtDay(b) === fmtDay(a) ? '' : fmtDay(b) + ' '}${fmtClock(b)}`
}

export function fmtSpan(ms) {
  if (ms < 1000) return `${Math.round(ms)} ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim()
  return `${Math.round(h / 24)} days`
}

export function fmtOffset(ms) {
  if (ms <= 0) return '+0:00'
  const s = Math.round(ms / 1000)
  if (s < 3600) return `+${Math.floor(s / 60)}:${p2(s % 60)}`
  return `+${Math.floor(s / 3600)}h${p2(Math.floor((s % 3600) / 60))}`
}

// Severity and status map onto Chakra's own colour palettes.
export const SEV = {
  critical: { label: 'Critical', rank: 0, palette: 'red' },
  high: { label: 'High', rank: 1, palette: 'orange' },
  medium: { label: 'Medium', rank: 2, palette: 'yellow' },
  low: { label: 'Low', rank: 3, palette: 'gray' }
}
export const STATUS_LABEL = { new: 'New', investigating: 'Investigating', resolved: 'Resolved' }
export const STATUS_PALETTE = { new: 'blue', investigating: 'purple', resolved: 'green' }

// CSS variable for a Chakra colour token, for the few places (SVG) that cannot take style props.
export const cv = (token) => `var(--chakra-colors-${token.replace(/\./g, '-')})`
export const sevColor = (s) => cv(`${SEV[s].palette}.solid`)

export const ruleName = (id) => RULE_BY_ID[id]?.name ?? id
export const ruleShort = (id) => RULE_BY_ID[id]?.short ?? id

export function plural(n, one, many = `${one}s`) {
  return `${fmtNum(n)} ${n === 1 ? one : many}`
}
