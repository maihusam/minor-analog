import Papa from 'papaparse'
import {
  COLUMN_ALIASES,
  EVENT_TYPE_ALIASES,
  MAX_REJECTED_STORED,
  REQUIRED_COLUMNS
} from './config.js'
import { COLUMN_LABEL } from '../shared/ruleMeta.js'

const squash = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const TYPE_LOOKUP = new Map()
for (const [canonical, list] of Object.entries(EVENT_TYPE_ALIASES)) {
  for (const raw of list) TYPE_LOOKUP.set(raw, canonical)
}

export function normalizeType(raw) {
  const key = String(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
  return TYPE_LOOKUP.get(key) || key
}

// Timestamps without a zone are read as UTC so results do not depend on the
// laptop's time zone.
const TS_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i

export function parseTimestamp(value) {
  const s = String(value).trim()
  if (!s) return null
  const m = TS_RE.exec(s)
  if (m) {
    const [, y, mo, d, h, mi, sec = '0', ms = '0', zone] = m
    let t = Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec, +ms.padEnd(3, '0'))
    if (zone && zone.toUpperCase() !== 'Z') {
      const sign = zone[0] === '-' ? -1 : 1
      const digits = zone.slice(1).replace(':', '')
      t -= sign * (+digits.slice(0, 2) * 60 + +digits.slice(2)) * 60000
    }
    if (Number.isNaN(t)) return null
    // Date.UTC rolls 2026-02-31 over to March; treat that as invalid.
    const back = new Date(t)
    if (!zone && (back.getUTCMonth() !== +mo - 1 || back.getUTCDate() !== +d)) return null
    return t
  }
  const t = Date.parse(s)
  return Number.isNaN(t) ? null : t
}

function mapHeaders(fields) {
  const map = {} // canonical -> actual header name
  for (const field of fields) {
    const key = squash(field)
    for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
      if (!map[canonical] && aliases.includes(key)) {
        map[canonical] = field
        break
      }
    }
  }
  return map
}

/**
 * Turns CSV text into normalised events.
 * Returns { ok: false, error } when the file cannot be used at all, otherwise
 * { ok: true, events, rejected, rejectedCount, nonEmpty, rowCount }.
 */
export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (!text.trim()) return { ok: false, error: 'The file is empty.' }

  const result = Papa.parse(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim()
  })

  const fields = result.meta.fields || []
  const headerMap = mapHeaders(fields)
  const missing = REQUIRED_COLUMNS.filter((c) => !headerMap[c])
  if (missing.length) {
    return {
      ok: false,
      error: `Missing required columns: ${missing.map((c) => COLUMN_LABEL[c]).join(', ')}`
    }
  }
  if (!result.data.length) return { ok: false, error: 'The file has a header but no data rows.' }

  // Row-level problems reported by the CSV parser (ragged rows, broken quotes).
  const parserErrors = new Map()
  for (const err of result.errors) {
    if (typeof err.row === 'number' && !parserErrors.has(err.row)) {
      parserErrors.set(err.row, err.message)
    }
  }

  const events = []
  const rejected = []
  let rejectedCount = 0
  const nonEmpty = new Set()

  const reject = (rowIndex, reason) => {
    rejectedCount++
    if (rejected.length < MAX_REJECTED_STORED) rejected.push({ rowNumber: rowIndex + 2, reason })
  }

  const get = (row, key) => {
    const col = headerMap[key]
    if (!col) return ''
    const v = row[col]
    return v == null ? '' : String(v).trim()
  }

  result.data.forEach((row, i) => {
    if (parserErrors.has(i)) return reject(i, `Malformed row: ${parserErrors.get(i)}`)

    const t = parseTimestamp(get(row, 'timestamp'))
    if (t == null) return reject(i, 'Invalid or missing timestamp')

    const typeRaw = get(row, 'type')
    if (!typeRaw) return reject(i, 'Missing event type')

    const user = get(row, 'user')
    const ip = get(row, 'ip')
    if (!user && !ip) return reject(i, 'Missing both user and client IP')

    let port = null
    const portRaw = get(row, 'port')
    if (portRaw) {
      port = Number(portRaw)
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        return reject(i, `Invalid port "${portRaw}"`)
      }
    }

    const ev = {
      t,
      ts: new Date(t).toISOString(),
      user: user || null,
      ip: ip || null,
      service: get(row, 'service') || null,
      message: get(row, 'message') || null,
      type: normalizeType(typeRaw),
      port,
      filePath: get(row, 'filePath') || null,
      location: get(row, 'location') || null
    }
    events.push(ev)

    if (ev.user) nonEmpty.add('user')
    if (ev.ip) nonEmpty.add('ip')
    if (ev.service) nonEmpty.add('service')
    if (ev.message) nonEmpty.add('message')
    if (ev.port != null) nonEmpty.add('port')
    if (ev.filePath) nonEmpty.add('filePath')
    if (ev.location) nonEmpty.add('location')
  })

  if (!events.length) {
    return { ok: false, error: `No valid rows found (${rejectedCount} rows were rejected).` }
  }
  nonEmpty.add('timestamp')
  nonEmpty.add('type')

  return { ok: true, events, rejected, rejectedCount, nonEmpty, rowCount: events.length }
}
