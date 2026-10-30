// Usage: node scripts/bench.mjs [rows ...]   (default: 100000 500000 1000000)
// Times each stage of an import on generated data, with the default Node heap.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseCsv } from '../src/main/parser.js'
import { analyze } from '../src/main/analyzer.js'
import { openDb } from '../src/main/db.js'
import { generateDataset, toCsv } from './lib/dataset.mjs'

const sizes = process.argv.slice(2).map(Number).filter(Boolean)
if (!sizes.length) sizes.push(100000, 500000, 1000000)

const mb = (n) => Math.round(n / 1048576)
const rows = []

for (const n of sizes) {
  const text = toCsv(generateDataset({ rows: n, seed: 5 }).rows)
  const dir = mkdtempSync(join(tmpdir(), 'lg-bench-'))
  const db = openDb(join(dir, 'bench.db'))

  let t = performance.now()
  const parsed = parseCsv(text)
  const parseMs = performance.now() - t
  parsed.events.forEach((e, i) => (e.id = i + 1))

  t = performance.now()
  const analysis = analyze(parsed.events, parsed.nonEmpty)
  const detectMs = performance.now() - t

  t = performance.now()
  db.saveImport({ filename: 'bench.csv', parsed, analysis })
  const saveMs = performance.now() - t

  t = performance.now()
  db.getSummary(1)
  db.getTimeline(1)
  db.listAlerts({ importId: 1 })
  const queryMs = performance.now() - t

  rows.push({
    rows: n.toLocaleString('en-US'),
    csvMB: mb(Buffer.byteLength(text)),
    parseS: (parseMs / 1000).toFixed(1),
    detectS: (detectMs / 1000).toFixed(1),
    saveS: (saveMs / 1000).toFixed(1),
    uiQueriesMs: Math.round(queryMs),
    alerts: analysis.alerts.length,
    peakRssMB: mb(process.memoryUsage().rss)
  })
  db.close()
  rmSync(dir, { recursive: true, force: true })
}

console.table(rows)
