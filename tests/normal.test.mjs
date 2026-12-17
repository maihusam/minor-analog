import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/main/db.js'
import { runImport } from '../src/main/importer.js'
import { usualHours } from '../src/main/normal.js'
import { generateDataset, toCsv } from '../scripts/lib/dataset.mjs'

const csv = toCsv(generateDataset({ rows: 6000, seed: 11 }).rows)

async function open(text) {
  const db = openDb(':memory:')
  const { importId } = await runImport({ db, text, filename: 'logs.csv' })
  const alerts = db.listAlerts({ importId }).rows
  const normal = (ruleId) => db.getNormal(alerts.find((a) => a.ruleId === ruleId).id)
  return { db, alerts, normal }
}
const fact = (found, label) => found.facts.find((f) => f.label === label)

test('usual hours may run past midnight', () => {
  const hours = Array(24).fill(0)
  for (const h of [22, 23, 0, 1]) hours[h] = 10
  assert.deepEqual(usualHours(hours), { from: 22, length: 4 })
  assert.equal(usualHours(Array(24).fill(0)), null)
})

test('a login from a new place, address and hour is called unusual', async () => {
  const { normal } = await open(csv)
  const found = normal('R2')
  assert.equal(found.scope, 'user')
  for (const label of ['Place', 'Address', 'Time'])
    assert.equal(fact(found, label).odd, true, label)
})

test('an account with no history is compared with everyone else, and says so', async () => {
  const { normal } = await open(csv)
  const found = normal('R7')
  assert.equal(found.scope, 'everyone')
  assert.equal(found.own, 0)
})

test('a volume spike is left out of what is usual, beyond its stored evidence too', async () => {
  const { db, alerts } = await open(csv)
  const spike = alerts.find((a) => a.ruleId === 'R4')
  assert.ok(spike.evidenceTotal > 50)
  const found = db.getNormal(spike.id)
  assert.equal(
    found.alertHours.reduce((a, b) => a + b, 0),
    spike.evidenceTotal
  )
  assert.match(fact(found, 'Source').nowNote, /nowhere else|of the spike/)
})

test('a file with too little to compare calls nothing unusual', async () => {
  const rows = Array.from(
    { length: 6 },
    (_, i) => `2026-03-01 10:0${i}:00,asha,10.0.0.1,ssh,Failed password,LOGIN_FAILED`
  )
  const { normal } = await open(
    ['timestamp,user,ip,service,message,event_type', ...rows].join('\n')
  )
  const found = normal('R1')
  assert.equal(found.enough, false)
  assert.ok(found.facts.every((f) => f.odd === null))
})

test('every alert has an answer', async () => {
  const { db, alerts } = await open(csv)
  for (const a of alerts) assert.ok(db.getNormal(a.id).facts.length >= 1, a.ruleId)
  assert.equal(db.getNormal(99999), null)
})
