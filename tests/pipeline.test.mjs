import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { locate } from '../src/main/places.js'
import { openDb } from '../src/main/db.js'
import { runImport } from '../src/main/importer.js'
import { sampleLines } from '../src/main/preview.js'
import {
  cleanLlmText,
  explainAlerts,
  getOllamaStatus,
  buildPrompt,
  buildMessages
} from '../src/main/llm.js'
import { buildReportHtml } from '../src/main/report.js'
import { generateDataset, makeFixtures, toCsv } from '../scripts/lib/dataset.mjs'

const data = generateDataset({ rows: 6000, seed: 11 })
const csv = toCsv(data.rows)
const expectedRules = data.truth.flatMap((t) => t.rules).sort()

async function importInto(db, text = csv, filename = 'logs.csv') {
  return runImport({ db, text, filename })
}

test('every planted attack is found and nothing else is (precision and recall per rule)', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const { rows } = db.listAlerts({ importId: res.importId })
  assert.deepEqual(rows.map((r) => r.ruleId).sort(), expectedRules)
  for (const t of data.truth) {
    for (const rule of t.rules) {
      assert.ok(
        rows.some((r) => r.ruleId === rule && r.subject === t.subject),
        `${rule} for ${t.subject} was not found`
      )
    }
  }
})

test('same file twice gives identical alerts (repeatable)', async () => {
  const db = openDb(':memory:')
  const a = await importInto(db)
  const b = await importInto(db)
  const key = (id) =>
    db
      .listAlerts({ importId: id })
      .rows.map((r) => `${r.ruleId}|${r.subject}|${r.firstT}|${r.title}`)
  assert.deepEqual(key(a.importId), key(b.importId))
})

test('every alert is traceable to at least one stored event', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  for (const row of db.listAlerts({ importId: res.importId }).rows) {
    const detail = db.getAlert(row.id)
    assert.ok(detail.events.length >= 1, `${row.ruleId} has no evidence`)
    assert.ok(detail.events.length <= 50)
  }
})

test('insufficient data: R3 and R5 are reported as skipped, no false alerts', async () => {
  const db = openDb(':memory:')
  const text = makeFixtures(data.rows)['insufficient.csv']
  const res = await importInto(db, text, 'insufficient.csv')
  assert.deepEqual(res.skippedRules.map((s) => s.rule).sort(), ['R3', 'R5'])
  assert.equal(res.alertCount, 0)
  assert.deepEqual(
    db
      .getImport(res.importId)
      .skippedRules.map((s) => s.rule)
      .sort(),
    ['R3', 'R5']
  )
})

test('deleting an import removes its events, alerts and explanations', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  assert.ok(db.deleteImport(res.importId))
  for (const table of ['events', 'alerts', 'alert_events', 'explanations', 'rejected_rows']) {
    assert.equal(db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table)
  }
})

test('analyst workflow: status and notes persist and are validated', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const [first] = db.listAlerts({ importId: res.importId }).rows
  db.updateAlert(first.id, { status: 'investigating', note: 'Calling the owner' })
  const got = db.getAlert(first.id).alert
  assert.equal(got.status, 'investigating')
  assert.equal(got.note, 'Calling the owner')
  assert.throws(() => db.updateAlert(first.id, { status: 'bogus' }))
  assert.equal(db.getSummary(res.importId).byStatus.investigating, 1)
})

test('summary and timeline queries return consistent numbers', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const s = db.getSummary(res.importId)
  assert.equal(s.totalEvents, data.rows.length)
  assert.equal(s.totalAlerts, expectedRules.length)
  const tl = db.getTimeline(res.importId)
  assert.equal(
    tl.buckets.reduce((n, b) => n + b.n, 0),
    data.rows.length
  )
  assert.equal(tl.alerts.length, expectedRules.length)
  const zoom = db.getTimeline(res.importId, tl.alerts[0].firstT - 60000, tl.alerts[0].lastT + 60000)
  assert.ok(zoom.bucketMs < tl.bucketMs)
})

test('report renders every alert and escapes log text', async () => {
  const db = openDb(':memory:')
  const text = csv.replace('svc_backup', 'svc_<script>alert(1)</script>')
  const res = await importInto(db, text)
  const html = buildReportHtml(db, res.importId)
  assert.ok(!html.includes('<script>alert(1)'))
  assert.equal((html.match(/class="alert"/g) || []).length, expectedRules.length)
})

// ---- the local model -------------------------------------------------------

function mockOllama({
  reply = 'Several failed sign-ins followed by a success suggests the account may have been guessed. Review the account activity that followed.',
  models = ['qwen2.5:0.5b']
} = {}) {
  const server = http.createServer((req, res) => {
    if (req.url === '/api/tags') {
      res.setHeader('Content-Type', 'application/json')
      res.end(
        JSON.stringify({
          models: models.map((name) => ({ name, size: 400e6, details: { parameter_size: '0.5B' } }))
        })
      )
    } else if (req.url === '/api/chat') {
      let body = ''
      req.on('data', (c) => (body += c))
      req.on('end', () => {
        server.lastRequest = JSON.parse(body)
        server.requests = (server.requests || 0) + 1
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ message: { role: 'assistant', content: reply } }))
      })
    } else {
      res.statusCode = 404
      res.end()
    }
  })
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` })
    )
  )
}

test('T12 with a local model reachable, every alert gets an AI explanation and no outside host is used', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const { server, url } = await mockOllama()
  try {
    const ids = db.pendingExplainIds(res.importId)
    const progress = []
    const out = await explainAlerts(db, ids, {
      url,
      importId: res.importId,
      emit: (p) => progress.push(p)
    })
    assert.equal(out.llmCount, ids.length)
    assert.equal(progress.length, ids.length)
    assert.equal(progress.at(-1).done, ids.length)
    for (const id of ids) {
      const ex = db.getAlert(id).explanation
      assert.equal(ex.source, 'llm')
      assert.equal(ex.model, 'qwen2.5:0.5b')
      assert.ok(ex.durationMs >= 0)
    }
    assert.equal(server.lastRequest.model, 'qwen2.5:0.5b')
    assert.equal(server.lastRequest.stream, false)
    assert.equal(db.pendingExplainIds(res.importId).length, 0)
  } finally {
    server.close()
  }
})

test('Ollama not running: alerts still get a template explanation and nothing throws', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const ids = db.pendingExplainIds(res.importId)
  const out = await explainAlerts(db, ids, { url: 'http://127.0.0.1:1' })
  assert.equal(out.llmCount, 0)
  for (const id of ids) assert.equal(db.getAlert(id).explanation.source, 'template')
  assert.equal((await getOllamaStatus(db.getSettings(), 'http://127.0.0.1:1')).running, false)
})

test('model not installed is reported and the template is used', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const { server, url } = await mockOllama({ models: ['llama3.2:1b'] })
  try {
    const status = await getOllamaStatus(db.getSettings(), url)
    assert.equal(status.running, true)
    assert.equal(status.modelInstalled, false)
    await explainAlerts(db, db.pendingExplainIds(res.importId), { url })
    assert.ok(
      db
        .listAlerts({ importId: res.importId })
        .rows.every((r) => r.explanationSource === 'template')
    )
  } finally {
    server.close()
  }
})

test('unusable model output falls back to the template', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const { server, url } = await mockOllama({ reply: '  ' })
  try {
    await explainAlerts(db, db.pendingExplainIds(res.importId), { url })
    assert.ok(
      db
        .listAlerts({ importId: res.importId })
        .rows.every((r) => r.explanationSource === 'template')
    )
  } finally {
    server.close()
  }
})

test('model output is cleaned: markdown, labels, runaway length and cut-off sentences', () => {
  assert.equal(cleanLlmText(''), null)
  assert.equal(cleanLlmText('ok.'), null)
  const cleaned = cleanLlmText(
    'Explanation: **Many** failed logins in a row look like password guessing. The account may be at risk.\n- Check the source IPs. And then it gets cut o'
  )
  assert.ok(!cleaned.includes('**'))
  assert.ok(!cleaned.startsWith('Explanation'))
  assert.ok(!/cut o$/.test(cleaned))
  const long = Array.from(
    { length: 12 },
    (_, i) => `Sentence number ${i} says something fairly ordinary here.`
  ).join(' ')
  assert.ok(cleanLlmText(long).length <= 520)
})

test('the chat turns carry the facts and the rule background, nothing else from the log', () => {
  const alert = { ruleId: 'R1', summary: '5 failed logins for bob.' }
  const msgs = buildMessages(alert)
  assert.deepEqual(
    msgs.map((m) => m.role),
    ['system', 'user', 'assistant', 'user']
  )
  assert.match(
    msgs[3].content,
    /Rule: Repeated failed logins\nFacts: 5 failed logins for bob\.\nBackground: [^\n]+/
  )
  assert.equal(buildPrompt(alert), msgs[3].content)
})

test('a reply that repeats the prompt is rejected', () => {
  assert.equal(
    cleanLlmText('Facts: Rule "Port scan". 3 ports probed. Background: scanning maps services.'),
    null
  )
})

test('a poor answer does not switch the model off for the remaining alerts', async () => {
  const db = openDb(':memory:')
  const res = await importInto(db)
  const { server, url } = await mockOllama({ reply: 'ok' })
  try {
    const ids = db.pendingExplainIds(res.importId)
    const out = await explainAlerts(db, ids, { url })
    assert.equal(out.llmCount, 0)
    assert.equal(server.requests, ids.length) // every alert still went to the model
  } finally {
    server.close()
  }
})

test('filtering by a user or IP finds every alert whose evidence names it', async () => {
  const db = openDb(':memory:')
  const { importId } = await importInto(db)
  const all = db.listAlerts({ importId }).rows
  const detail = all.map((a) => db.getAlert(a.id))
  const ip = detail.flatMap((d) => d.events).find((e) => e.ip).ip
  const expected = detail
    .filter((d) => d.alert.subject === ip || d.events.some((e) => e.ip === ip || e.user === ip))
    .map((d) => d.alert.id)
    .sort()
  const found = db
    .listAlerts({ importId, entity: ip })
    .rows.map((a) => a.id)
    .sort()
  assert.ok(found.length > 0)
  assert.deepEqual(found, expected)
  assert.equal(db.listAlerts({ importId, entity: 'nobody-here' }).rows.length, 0)
})

test('overview figures add up to the file', async () => {
  const db = openDb(':memory:')
  const { importId } = await importInto(db)
  const { days, heat, users, ips } = db.getStats(importId)
  const summary = db.getSummary(importId)
  const sum = (list, key) => list.reduce((n, item) => n + item[key], 0)
  assert.equal(sum(days, 'events'), summary.totalEvents)
  assert.equal(sum(days, 'alerts'), summary.totalAlerts)
  assert.equal(sum(heat, 'events'), summary.totalEvents)
  assert.ok(days.every((d, i) => i === 0 || d.t - days[i - 1].t === 86400000))
  assert.ok(heat.every((c) => c.weekday >= 0 && c.weekday < 7 && c.hour >= 0 && c.hour < 24))
  // the same number the entity filter would show
  for (const top of [users[0], ips[0]]) {
    assert.equal(db.listAlerts({ importId, entity: top.value }).rows.length >= top.alerts, true)
  }
})

test('each case in the list carries its own breakdown', async () => {
  const db = openDb(':memory:')
  const { importId } = await importInto(db)
  const summary = db.getSummary(importId)
  const [item] = db.listImports()
  const sum = Object.values(item.bySeverity).reduce((a, b) => a + b, 0)
  assert.equal(sum, summary.totalAlerts)
  assert.equal(item.resolvedCount, 0)
  assert.deepEqual(item.skippedRules, summary.skippedRules)
  assert.deepEqual([item.firstT, item.lastT], [summary.firstT, summary.lastT])
  db.updateAlert(db.listAlerts({ importId }).rows[0].id, { status: 'resolved' })
  assert.equal(db.listImports()[0].resolvedCount, 1)
})

test('places come from the log, and an alert away from home names both ends', async () => {
  const db = openDb(':memory:')
  const { importId } = await importInto(db)
  const { places, alerts } = db.getPlaces(importId)
  assert.ok(places.some((p) => p.name === 'Pune, IN'))
  assert.ok(!places.some((p) => p.name === 'Unknown'))
  const moscow = alerts.find((a) => a.name === 'Moscow, RU')
  assert.deepEqual(moscow.at, [55.8, 37.6])
  assert.match(moscow.usual.name, /, IN$/)
})

test('a place is found by city, country or both, and never guessed', () => {
  assert.deepEqual(locate('Frankfurt, DE'), locate('Frankfurt, Germany'))
  assert.deepEqual(locate('Bangalore, India'), locate('Bengaluru, IN'))
  assert.ok(locate('Japan')[0] > 30)
  for (const text of ['Unknown', '', 'Nowhereville, IN', 'office 3'])
    assert.equal(locate(text), null)
})

test('the import reports real lines and findings while it runs', async () => {
  const db = openDb(':memory:')
  const news = []
  const res = await runImport({ db, text: csv, filename: 'logs.csv' }, (p) => news.push(p))
  const sample = news.find((p) => p.sample).sample
  const fileLines = new Set(csv.split(/\r?\n/).slice(1))
  assert.ok(sample.length > 20)
  assert.ok(sample.every((l) => [...fileLines].some((f) => f.startsWith(l.slice(0, 60)))))
  const { found } = news.find((p) => p.found)
  assert.equal(found.alerts, res.alertCount)
  assert.equal(found.lines.length, Math.min(9, res.alertCount))
  assert.equal(found.lines[0].severity, 'critical')
})

test('sample lines cope with tiny and broken files', () => {
  assert.deepEqual(sampleLines('only a heading'), [])
  assert.deepEqual(sampleLines('a,b\n1,2'), ['1,2'])
  const endless = sampleLines(`a,b\n${'x\u0000'.repeat(50000)}`)
  assert.ok(endless.every((l) => l.length <= 220))
})
