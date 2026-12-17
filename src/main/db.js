import { DatabaseSync } from 'node:sqlite'
import { DEFAULT_SETTINGS, MAX_EVIDENCE } from './config.js'
import { STATUSES } from '../shared/ruleMeta.js'
import { describeNormal } from './normal.js'
import { locate } from './places.js'

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS imports (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  filename       TEXT NOT NULL,
  imported_at    TEXT NOT NULL,
  row_count      INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  skipped_rules  TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY,
  import_id  INTEGER NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
  ts         TEXT NOT NULL,
  t          INTEGER NOT NULL,
  user       TEXT,
  ip         TEXT,
  service    TEXT,
  message    TEXT,
  event_type TEXT,
  port       INTEGER,
  file_path  TEXT,
  location   TEXT
);

CREATE TABLE IF NOT EXISTS rejected_rows (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  import_id  INTEGER NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  reason     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  import_id      INTEGER NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
  rule_id        TEXT NOT NULL,
  severity       TEXT NOT NULL CHECK (severity IN ('critical','high','medium','low')),
  title          TEXT NOT NULL,
  summary        TEXT NOT NULL,
  subject        TEXT,
  first_t        INTEGER NOT NULL,
  last_t         INTEGER NOT NULL,
  evidence_total INTEGER NOT NULL DEFAULT 0,
  incident       INTEGER,
  status         TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','investigating','resolved')),
  note           TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_events (
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  PRIMARY KEY (alert_id, event_id)
);

CREATE TABLE IF NOT EXISTS explanations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id    INTEGER NOT NULL UNIQUE REFERENCES alerts(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN ('llm','template')),
  model       TEXT,
  prompt      TEXT,
  text        TEXT NOT NULL,
  duration_ms INTEGER,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_import_t ON events(import_id, t);
CREATE INDEX IF NOT EXISTS idx_alerts_import ON alerts(import_id, severity);
CREATE INDEX IF NOT EXISTS idx_alert_events_event ON alert_events(event_id);
`

const SEV_RANK = `CASE a.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END`

const plain = (row) => (row ? { ...row } : null)
const plainAll = (rows) => rows.map((r) => ({ ...r }))

const BUCKET_STEPS = [
  1000, 5000, 15000, 30000, 60000, 120000, 300000, 600000, 900000, 1800000, 3600000, 7200000,
  10800000, 21600000, 43200000, 86400000
]

function pickBucket(spanMs, target = 140) {
  const want = spanMs / target
  return BUCKET_STEPS.find((s) => s >= want) || BUCKET_STEPS[BUCKET_STEPS.length - 1]
}

const alertRow = (r) => ({
  id: r.id,
  ruleId: r.rule_id,
  severity: r.severity,
  status: r.status,
  title: r.title,
  summary: r.summary,
  subject: r.subject,
  firstT: r.first_t,
  lastT: r.last_t,
  incident: r.incident,
  evidenceTotal: r.evidence_total,
  note: r.note,
  importId: r.import_id
})

const eventRow = (r) => ({
  id: r.id,
  t: r.t,
  ts: r.ts,
  user: r.user,
  ip: r.ip,
  service: r.service,
  message: r.message,
  type: r.event_type,
  port: r.port,
  filePath: r.file_path,
  location: r.location
})

const explanationRow = (r) =>
  r && {
    alertId: r.alert_id,
    source: r.source,
    model: r.model,
    text: r.text,
    durationMs: r.duration_ms,
    createdAt: r.created_at
  }

export function openDb(path) {
  const db = new DatabaseSync(path)
  db.exec(SCHEMA)

  const q = (sql) => db.prepare(sql)
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const out = fn()
      db.exec('COMMIT')
      return out
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  return {
    raw: db,
    close: () => db.close(),

    maxEventId: () => q('SELECT COALESCE(MAX(id), 0) AS m FROM events').get().m,

    /** Saves one import (events, rejected rows, alerts, evidence links) atomically. */
    saveImport({ filename, parsed, analysis }) {
      return tx(() => {
        const importId = Number(
          q(
            `INSERT INTO imports (filename, imported_at, row_count, rejected_count, skipped_rules)
             VALUES (?, ?, ?, ?, ?)`
          ).run(
            filename,
            new Date().toISOString(),
            parsed.rowCount,
            parsed.rejectedCount,
            JSON.stringify(analysis.skipped)
          ).lastInsertRowid
        )

        const insEvent = q(
          `INSERT INTO events (id, import_id, ts, t, user, ip, service, message, event_type, port, file_path, location)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        for (const e of parsed.events) {
          insEvent.run(
            e.id,
            importId,
            e.ts,
            e.t,
            e.user,
            e.ip,
            e.service,
            e.message,
            e.type,
            e.port,
            e.filePath,
            e.location
          )
        }

        const insRej = q(
          'INSERT INTO rejected_rows (import_id, row_number, reason) VALUES (?, ?, ?)'
        )
        for (const r of parsed.rejected) insRej.run(importId, r.rowNumber, r.reason)

        const insAlert = q(
          `INSERT INTO alerts (import_id, rule_id, severity, title, summary, subject, first_t, last_t,
                               evidence_total, incident, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        const insLink = q('INSERT OR IGNORE INTO alert_events (alert_id, event_id) VALUES (?, ?)')
        const now = new Date().toISOString()
        const alertIds = []
        for (const a of analysis.alerts) {
          const id = Number(
            insAlert.run(
              importId,
              a.ruleId,
              a.severity,
              a.title,
              a.summary,
              a.subject,
              a.firstT,
              a.lastT,
              a.evidenceTotal,
              a.incident ?? null,
              now
            ).lastInsertRowid
          )
          alertIds.push(id)
          for (const eventId of a.eventIds) insLink.run(id, eventId)
        }
        return { importId, alertIds }
      })
    },

    listImports() {
      const alerts = (where) =>
        `(SELECT COUNT(*) FROM alerts a WHERE a.import_id = i.id AND ${where})`
      return plainAll(
        q(
          `SELECT i.id, i.filename, i.imported_at, i.row_count, i.rejected_count, i.skipped_rules,
                  ${alerts('1')} AS alert_count,
                  ${alerts("a.severity = 'critical'")} AS critical,
                  ${alerts("a.severity = 'high'")} AS high,
                  ${alerts("a.severity = 'medium'")} AS medium,
                  ${alerts("a.severity = 'low'")} AS low,
                  ${alerts("a.status = 'resolved'")} AS resolved,
                  (SELECT MIN(t) FROM events e WHERE e.import_id = i.id) AS first_t,
                  (SELECT MAX(t) FROM events e WHERE e.import_id = i.id) AS last_t
           FROM imports i ORDER BY i.id DESC`
        ).all()
      ).map((r) => ({
        id: r.id,
        filename: r.filename,
        importedAt: r.imported_at,
        rowCount: r.row_count,
        rejectedCount: r.rejected_count,
        skippedRules: JSON.parse(r.skipped_rules || '[]'),
        alertCount: r.alert_count,
        criticalCount: r.critical,
        bySeverity: { critical: r.critical, high: r.high, medium: r.medium, low: r.low },
        resolvedCount: r.resolved,
        firstT: r.first_t,
        lastT: r.last_t
      }))
    },

    getImport(id) {
      const r = plain(q('SELECT * FROM imports WHERE id = ?').get(id))
      if (!r) return null
      return {
        id: r.id,
        filename: r.filename,
        importedAt: r.imported_at,
        rowCount: r.row_count,
        rejectedCount: r.rejected_count,
        skippedRules: JSON.parse(r.skipped_rules || '[]')
      }
    },

    deleteImport: (id) => q('DELETE FROM imports WHERE id = ?').run(id).changes > 0,

    getSummary(importId) {
      const imp = this.getImport(importId)
      if (!imp) return null
      const range = plain(
        q('SELECT MIN(t) AS a, MAX(t) AS b FROM events WHERE import_id = ?').get(importId)
      )
      const count = (sql) =>
        q(sql)
          .all(importId)
          .map((r) => ({ ...r }))
      const sev = Object.fromEntries(
        count(
          'SELECT severity AS k, COUNT(*) AS n FROM alerts WHERE import_id = ? GROUP BY severity'
        ).map((r) => [r.k, r.n])
      )
      const status = Object.fromEntries(
        count(
          'SELECT status AS k, COUNT(*) AS n FROM alerts WHERE import_id = ? GROUP BY status'
        ).map((r) => [r.k, r.n])
      )
      const byRule = count(
        'SELECT rule_id AS ruleId, COUNT(*) AS n FROM alerts WHERE import_id = ? GROUP BY rule_id'
      )
      const incidents = q(
        'SELECT COUNT(DISTINCT incident) AS n FROM alerts WHERE import_id = ? AND incident IS NOT NULL'
      ).get(importId).n
      const explained = q(
        `SELECT COUNT(*) AS n FROM explanations e JOIN alerts a ON a.id = e.alert_id WHERE a.import_id = ?`
      ).get(importId).n
      const total = Object.values(sev).reduce((s, n) => s + n, 0)
      return {
        import: imp,
        totalEvents: imp.rowCount,
        totalAlerts: total,
        bySeverity: sev,
        byStatus: status,
        byRule,
        incidents,
        explained,
        firstT: range.a,
        lastT: range.b,
        skippedRules: imp.skippedRules
      }
    },

    getTimeline(importId, from, to) {
      const range = plain(
        q('SELECT MIN(t) AS a, MAX(t) AS b FROM events WHERE import_id = ?').get(importId)
      )
      if (range.a == null)
        return { from: 0, to: 0, bucketMs: 60000, buckets: [], alerts: [], fullFrom: 0, fullTo: 0 }
      const lo = Math.max(from ?? range.a, range.a)
      const hi = Math.min(to ?? range.b, range.b)
      const bucketMs = pickBucket(Math.max(hi - lo, 1))
      const buckets = plainAll(
        q(
          `SELECT CAST(t / ? AS INTEGER) * ? AS t, COUNT(*) AS n FROM events
           WHERE import_id = ? AND t >= ? AND t <= ? GROUP BY 1 ORDER BY 1`
        ).all(bucketMs, bucketMs, importId, lo, hi)
      )
      const alerts = plainAll(
        q(
          'SELECT * FROM alerts WHERE import_id = ? AND last_t >= ? AND first_t <= ? ORDER BY first_t'
        ).all(importId, lo, hi)
      ).map(alertRow)
      return { from: lo, to: hi, fullFrom: range.a, fullTo: range.b, bucketMs, buckets, alerts }
    },

    listAlerts({ importId, severity, ruleId, status, search, entity, sort = 'severity' }) {
      const where = ['a.import_id = ?']
      const args = [importId]
      for (const [col, val] of [
        ['severity', severity],
        ['rule_id', ruleId],
        ['status', status]
      ]) {
        if (val) {
          where.push(`a.${col} = ?`)
          args.push(val)
        }
      }
      if (search) {
        where.push(
          "(a.title LIKE ? ESCAPE '\\' OR a.subject LIKE ? ESCAPE '\\' OR a.summary LIKE ? ESCAPE '\\')"
        )
        const like = `%${String(search).replace(/[%_]/g, (c) => `\\${c}`)}%`
        args.push(like, like, like)
      }
      if (entity) {
        // the subject itself, or any event of the evidence that names it
        where.push(`(a.subject = ? OR EXISTS (SELECT 1 FROM alert_events ae JOIN events ev ON ev.id = ae.event_id
          WHERE ae.alert_id = a.id AND (ev.user = ? OR ev.ip = ?)))`)
        args.push(entity, entity, entity)
      }
      const order = sort === 'time' ? 'a.first_t ASC' : `${SEV_RANK}, a.first_t ASC`
      const rows = plainAll(
        q(
          `SELECT a.*, e.source AS explanation_source FROM alerts a
           LEFT JOIN explanations e ON e.alert_id = a.id
           WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 2000`
        ).all(...args)
      ).map((r) => ({ ...alertRow(r), explanationSource: r.explanation_source }))
      return { rows, total: rows.length }
    },

    /** Figures for the overview charts. */
    getStats(importId) {
      const DAY = 86400000
      const days = new Map()
      const slot = (day) => {
        if (!days.has(day)) days.set(day, { day, events: 0, alerts: 0, urgent: 0, incidents: 0 })
        return days.get(day)
      }
      for (const r of q(
        `SELECT CAST(t / ${DAY} AS INTEGER) AS day, COUNT(*) AS n FROM events
         WHERE import_id = ? GROUP BY day`
      ).all(importId))
        slot(r.day).events = r.n
      for (const r of q(
        `SELECT CAST(first_t / ${DAY} AS INTEGER) AS day, COUNT(*) AS n,
                SUM(severity IN ('critical','high')) AS urgent,
                COUNT(DISTINCT incident) AS incidents
         FROM alerts WHERE import_id = ? GROUP BY day`
      ).all(importId))
        Object.assign(slot(r.day), { alerts: r.n, urgent: r.urgent, incidents: r.incidents })

      // quiet days count too, so a trend line has no gaps
      const known = [...days.keys()].sort((a, b) => a - b)
      for (let d = known[0]; d < known[known.length - 1]; d++) slot(d)

      // weekday 0 is Sunday; day 0 of the epoch was a Thursday
      const heat = plainAll(
        q(
          `SELECT (CAST(t / ${DAY} AS INTEGER) + 4) % 7 AS weekday,
                  CAST(t / 3600000 AS INTEGER) % 24 AS hour,
                  COUNT(*) AS events,
                  SUM(event_type = 'LOGIN_FAILED') AS failed
           FROM events WHERE import_id = ? GROUP BY weekday, hour`
        ).all(importId)
      )

      const top = (column) =>
        plainAll(
          q(
            `SELECT e.${column} AS value, COUNT(DISTINCT a.id) AS alerts
             FROM alerts a
             JOIN alert_events ae ON ae.alert_id = a.id
             JOIN events e ON e.id = ae.event_id
             WHERE a.import_id = ? AND e.${column} IS NOT NULL AND e.${column} != ''
             GROUP BY e.${column} ORDER BY alerts DESC, value LIMIT 5`
          ).all(importId)
        )

      return {
        days: [...days.values()]
          .sort((a, b) => a.day - b.day)
          .map(({ day, ...rest }) => ({ t: day * DAY, ...rest })),
        heat,
        users: top('user'),
        ips: top('ip')
      }
    },

    /**
     * Where things happened, for the globe. Only places named in the log and known to the
     * offline city list are returned. `usual` is the user's most common place, given only
     * when the alert happened somewhere else.
     */
    getPlaces(importId) {
      const spots = new Map() // location text -> { name, at } or null
      const spot = (name) => {
        if (!spots.has(name)) {
          const at = locate(name)
          spots.set(name, at && { name, at })
        }
        return spots.get(name)
      }
      const places = []
      const usual = new Map() // user -> their most common place
      for (const r of q(
        `SELECT user, location, COUNT(*) AS n FROM events
         WHERE import_id = ? AND location IS NOT NULL GROUP BY user, location ORDER BY n DESC`
      ).all(importId)) {
        const found = spot(r.location)
        if (!found) continue
        if (r.user && !usual.has(r.user)) usual.set(r.user, found)
        const known = places.find((p) => p.name === r.location)
        if (known) known.events += r.n
        else places.push({ ...found, events: r.n })
      }
      const alerts = new Map()
      for (const r of q(
        `SELECT a.id, e.user, e.location FROM alerts a
         JOIN alert_events ae ON ae.alert_id = a.id JOIN events e ON e.id = ae.event_id
         WHERE a.import_id = ? AND e.location IS NOT NULL
         GROUP BY a.id, e.user, e.location ORDER BY MIN(e.t)`
      ).all(importId)) {
        const found = spot(r.location)
        if (!found) continue
        const home = usual.get(r.user)
        const away = home && home.name !== found.name
        const known = alerts.get(r.id)
        if (!known || (away && !known.usual))
          alerts.set(r.id, { id: r.id, ...found, usual: away ? home : null })
      }
      return { places: places.sort((a, b) => b.events - a.events), alerts: [...alerts.values()] }
    },

    getAlert(id) {
      const a = plain(q('SELECT * FROM alerts WHERE id = ?').get(id))
      if (!a) return null
      const events = plainAll(
        q(
          `SELECT e.* FROM events e JOIN alert_events ae ON ae.event_id = e.id
           WHERE ae.alert_id = ? ORDER BY e.t, e.id LIMIT ${MAX_EVIDENCE}`
        ).all(id)
      ).map(eventRow)
      const explanation = explanationRow(
        plain(q('SELECT * FROM explanations WHERE alert_id = ?').get(id))
      )
      const related = a.incident
        ? plainAll(
            q(
              `SELECT id, rule_id, severity, title, status, first_t FROM alerts
               WHERE import_id = ? AND incident = ? AND id != ? ORDER BY first_t`
            ).all(a.import_id, a.incident, id)
          ).map((r) => ({
            id: r.id,
            ruleId: r.rule_id,
            severity: r.severity,
            title: r.title,
            status: r.status,
            firstT: r.first_t
          }))
        : []
      return { alert: alertRow(a), events, explanation, related }
    },

    /** How the alert compares with the rest of its file. */
    getNormal(id) {
      const a = plain(q('SELECT * FROM alerts WHERE id = ?').get(id))
      return a && describeNormal(q, a)
    },

    updateAlert(id, { status, note }) {
      if (status !== undefined) {
        if (!STATUSES.includes(status)) throw new Error('Unknown status.')
        q('UPDATE alerts SET status = ? WHERE id = ?').run(status, id)
      }
      if (note !== undefined)
        q('UPDATE alerts SET note = ? WHERE id = ?').run(String(note).slice(0, 5000), id)
      return true
    },

    saveExplanation({ alertId, source, model, prompt, text, durationMs }) {
      q(
        `INSERT OR REPLACE INTO explanations (alert_id, source, model, prompt, text, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        alertId,
        source,
        model ?? null,
        prompt ?? null,
        text,
        durationMs ?? null,
        new Date().toISOString()
      )
    },

    /** Alerts still waiting for an explanation, most severe first. */
    pendingExplainIds: (importId) =>
      q(
        `SELECT a.id FROM alerts a LEFT JOIN explanations e ON e.alert_id = a.id
         WHERE a.import_id = ? AND e.id IS NULL ORDER BY ${SEV_RANK}, a.first_t`
      )
        .all(importId)
        .map((r) => r.id),

    alertIdsByImport: (importId) =>
      q('SELECT id FROM alerts WHERE import_id = ?')
        .all(importId)
        .map((r) => r.id),

    listRejected({ importId, limit = 200, offset = 0 }) {
      const rows = plainAll(
        q(
          'SELECT row_number, reason FROM rejected_rows WHERE import_id = ? ORDER BY row_number LIMIT ? OFFSET ?'
        ).all(importId, limit, offset)
      ).map((r) => ({ rowNumber: r.row_number, reason: r.reason }))
      const total = q('SELECT rejected_count AS n FROM imports WHERE id = ?').get(importId)?.n ?? 0
      return { rows, total }
    },

    getSettings() {
      return { ...DEFAULT_SETTINGS }
    }
  }
}
