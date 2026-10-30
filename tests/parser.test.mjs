import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseCsv, parseTimestamp, normalizeType } from '../src/main/parser.js'
import { runImport, UserError } from '../src/main/importer.js'
import { openDb } from '../src/main/db.js'
import { generateDataset, makeFixtures, toCsv } from '../scripts/lib/dataset.mjs'

const data = generateDataset({ rows: 3000, seed: 3 })
const fixtures = makeFixtures(data.rows)

function fileWith(name, content) {
  const dir = mkdtempSync(join(tmpdir(), 'logguard-'))
  const path = join(dir, name)
  writeFileSync(path, content, 'utf8')
  return path
}

test('T01 valid CSV: every row is imported, none rejected', () => {
  const r = parseCsv(toCsv(data.rows))
  assert.equal(r.ok, true)
  assert.equal(r.rowCount, data.rows.length)
  assert.equal(r.rejectedCount, 0)
})

test('T02 unsupported file type is refused before anything is saved', async () => {
  const db = openDb(':memory:')
  const path = fileWith('logs.txt', toCsv(data.rows.slice(0, 20)))
  await assert.rejects(
    runImport({ db, filePath: path }),
    (e) => e instanceof UserError && /Only \.csv/.test(e.message)
  )
  assert.equal(db.listImports().length, 0)
})

test('T03 empty file gives a clear error', async () => {
  const db = openDb(':memory:')
  await assert.rejects(
    runImport({ db, filePath: fileWith('empty.csv', fixtures['empty.csv']) }),
    /The file is empty/
  )
  assert.equal(parseCsv(fixtures['header-only.csv']).ok, false)
  assert.equal(db.listImports().length, 0)
})

test('T04 corrupted file never crashes: it is refused or the bad rows are isolated', () => {
  const r = parseCsv(fixtures['corrupt.csv'])
  assert.ok(r.ok === false || r.rejectedCount > 0)
})

test('T05 missing required column is named in the error', () => {
  const r = parseCsv(fixtures['missing-columns.csv'])
  assert.equal(r.ok, false)
  assert.equal(r.error, 'Missing required columns: User')
})

test('T06 mixed file: good rows kept, bad rows isolated with reasons', () => {
  const r = parseCsv(fixtures['mixed.csv'])
  assert.equal(r.ok, true)
  assert.equal(r.rowCount, 20)
  assert.equal(r.rejectedCount, 3)
  assert.ok(r.rejected.every((x) => x.reason && x.rowNumber > 1))
})

test('bad-values file: every row rejected, so the import is refused', () => {
  const r = parseCsv(fixtures['bad-values.csv'])
  assert.equal(r.ok, false)
  assert.match(r.error, /No valid rows/)
})

test('timestamps without a zone are read as UTC, impossible dates are rejected', () => {
  assert.equal(parseTimestamp('2026-03-02 09:00:00'), Date.UTC(2026, 2, 2, 9))
  assert.equal(parseTimestamp('2026-03-02T09:00:00Z'), Date.UTC(2026, 2, 2, 9))
  assert.equal(parseTimestamp('2026-03-02T14:30:00+05:30'), Date.UTC(2026, 2, 2, 9))
  assert.equal(parseTimestamp('2026-02-31 10:00:00'), null)
  assert.equal(parseTimestamp('yesterday'), null)
})

test('event types are normalised to the names the rules use', () => {
  assert.equal(normalizeType('Failed Login'), 'LOGIN_FAILED')
  assert.equal(normalizeType('auth-success'), 'LOGIN_SUCCESS')
  assert.equal(normalizeType('reboot'), 'RESTART')
  assert.equal(normalizeType('something else'), 'SOMETHING_ELSE')
})

test('header names are matched loosely (case, spaces, aliases)', () => {
  const csv = 'time,Username,Source IP,event type\n2026-03-02 09:00:00,bob,10.0.0.1,failed login\n'
  const r = parseCsv(csv)
  assert.equal(r.ok, true)
  assert.equal(r.events[0].type, 'LOGIN_FAILED')
  assert.equal(r.events[0].user, 'bob')
})
