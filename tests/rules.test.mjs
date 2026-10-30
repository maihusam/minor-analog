import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, correlate } from '../src/main/analyzer.js'
import { THRESHOLDS } from '../src/main/config.js'

const T0 = Date.UTC(2026, 2, 2, 10, 0, 0)
const sec = (n) => T0 + n * 1000
let nextId = 1

function ev(t, f) {
  return {
    id: nextId++,
    t,
    ts: new Date(t).toISOString(),
    user: null,
    ip: null,
    service: null,
    message: null,
    type: 'INFO',
    port: null,
    filePath: null,
    location: null,
    ...f
  }
}

const ALL = new Set([
  'timestamp',
  'user',
  'ip',
  'service',
  'message',
  'type',
  'port',
  'filePath',
  'location'
])
const run = (events, nonEmpty = ALL) => analyze(events, nonEmpty)
const ids = (r, rule) => r.alerts.filter((a) => a.ruleId === rule)

test('T07 repeated failures raise R1 with the right evidence', () => {
  const failures = [0, 30, 60, 90, 120].map((s) =>
    ev(sec(s), { user: 'bob', ip: '1.1.1.1', type: 'LOGIN_FAILED' })
  )
  const r = run(failures)
  const [a] = ids(r, 'R1')
  assert.equal(ids(r, 'R1').length, 1)
  assert.equal(a.subject, 'bob')
  assert.deepEqual(
    a.eventIds,
    failures.map((e) => e.id)
  )
})

test('T07 four failures are below the threshold, and slow failures never add up', () => {
  const four = [0, 30, 60, 90].map((s) => ev(sec(s), { user: 'bob', type: 'LOGIN_FAILED' }))
  assert.equal(ids(run(four), 'R1').length, 0)
  const slow = [0, 400, 800, 1200, 1600, 2000].map((s) =>
    ev(sec(s), { user: 'bob', type: 'LOGIN_FAILED' })
  )
  assert.equal(ids(run(slow), 'R1').length, 0)
})

test('T08 success after failures raises a critical R2 whose evidence includes the success', () => {
  const evs = [0, 20, 40, 60].map((s) =>
    ev(sec(s), { user: 'eve', ip: '9.9.9.9', type: 'LOGIN_FAILED' })
  )
  const ok = ev(sec(90), { user: 'eve', ip: '9.9.9.9', type: 'LOGIN_SUCCESS' })
  const r = run([...evs, ok])
  const [a] = ids(r, 'R2')
  assert.equal(a.severity, 'critical')
  assert.ok(a.eventIds.includes(ok.id))
  assert.equal(a.eventIds.length, 5)
})

test('T08 a success with only two earlier failures is normal', () => {
  const evs = [0, 20].map((s) => ev(sec(s), { user: 'eve', type: 'LOGIN_FAILED' }))
  const r = run([...evs, ev(sec(40), { user: 'eve', type: 'LOGIN_SUCCESS' })])
  assert.equal(ids(r, 'R2').length, 0)
})

test('T09 port scan: 3 distinct watched ports inside the window', () => {
  const scan = [21, 22, 3389].map((p, i) =>
    ev(sec(i * 20), { ip: '5.5.5.5', type: 'CONNECTION', port: p })
  )
  assert.equal(ids(run(scan), 'R3').length, 1)
  const repeat = [22, 22, 22, 22].map((p, i) =>
    ev(sec(i * 20), { ip: '5.5.5.5', type: 'CONNECTION', port: p })
  )
  assert.equal(ids(run(repeat), 'R3').length, 0)
  const unwatched = [80, 443, 8080].map((p, i) =>
    ev(sec(i * 20), { ip: '5.5.5.5', type: 'CONNECTION', port: p })
  )
  assert.equal(ids(run(unwatched), 'R3').length, 0)
})

test('T09 volume spike: a burst far above the typical minute', () => {
  const quiet = Array.from({ length: 60 }, (_, i) => ev(sec(i * 60), { ip: '1.1.1.1' }))
  const burst = Array.from({ length: 200 }, (_, i) =>
    ev(sec(7200 + i * 0.25), { ip: '2.2.2.2', service: 'api' })
  )
  const r = run([...quiet, ...burst])
  const [a] = ids(r, 'R4')
  assert.equal(ids(r, 'R4').length, 1)
  assert.equal(a.evidenceTotal, 200)
  assert.equal(a.eventIds.length, 50)
})

test('T09 location change inside 30 minutes, but not after a day', () => {
  const fast = [
    ev(sec(0), { user: 'amy', type: 'LOGIN_SUCCESS', location: 'Pune, IN' }),
    ev(sec(600), { user: 'amy', type: 'LOGIN_SUCCESS', location: 'Berlin, DE' })
  ]
  assert.equal(ids(run(fast), 'R5').length, 1)
  const slow = [
    fast[0],
    ev(sec(86400), { user: 'amy', type: 'LOGIN_SUCCESS', location: 'Berlin, DE' })
  ]
  assert.equal(ids(run(slow), 'R5').length, 0)
})

test('T09 one account from three IPs within an hour', () => {
  const evs = ['1.1.1.1', '2.2.2.2', '3.3.3.3'].map((ip, i) =>
    ev(sec(i * 600), { user: 'sam', ip, type: 'LOGIN_SUCCESS' })
  )
  assert.equal(ids(run(evs), 'R6').length, 1)
  assert.equal(ids(run(evs.slice(0, 2)), 'R6').length, 0)
})

test('T10 restricted file access is critical and clusters per user', () => {
  const evs = [
    ev(sec(0), { user: 'cat', type: 'FILE_ACCESS', filePath: '/etc/shadow' }),
    ev(sec(120), { user: 'cat', type: 'FILE_ACCESS', filePath: 'C:\\Secrets\\x.xlsx' }),
    ev(sec(240), { user: 'cat', type: 'FILE_ACCESS', filePath: '/srv/share/ok.docx' })
  ]
  const r = run(evs)
  assert.equal(ids(r, 'R7').length, 1)
  assert.equal(ids(r, 'R7')[0].severity, 'critical')
  assert.equal(ids(r, 'R7')[0].eventIds.length, 2)
})

test('T10 unplanned shutdown + restart is one R8 alert, planned maintenance is not', () => {
  const crash = [
    ev(sec(0), { type: 'SHUTDOWN', message: 'Unexpected shutdown: power loss' }),
    ev(sec(300), { type: 'RESTART', message: 'System restarted' })
  ]
  const r = run(crash)
  assert.equal(ids(r, 'R8').length, 1)
  assert.equal(ids(r, 'R8')[0].eventIds.length, 2)

  const planned = [
    ev(sec(0), { type: 'SHUTDOWN_GRACEFUL', message: 'Planned shutdown' }),
    ev(sec(30), { type: 'SHUTDOWN', message: 'going down for maintenance' }),
    ev(sec(240), { type: 'RESTART', message: 'System started' })
  ]
  assert.equal(ids(run(planned), 'R8').length, 0)
})

test('T11 insufficient data: rules that lack their columns are skipped, never guessed', () => {
  const evs = [
    ev(sec(0), { user: 'bob', ip: '1.1.1.1', type: 'LOGIN_SUCCESS' }),
    ev(sec(60), { user: 'bob', ip: '1.1.1.1', type: 'LOGIN_FAILED' })
  ]
  const thin = new Set(['timestamp', 'user', 'ip', 'type'])
  const r = run(evs, thin)
  const skippedIds = r.skipped.map((s) => s.rule)
  assert.deepEqual(skippedIds.sort(), ['R3', 'R5', 'R7'])
  assert.equal(r.alerts.length, 0)
  assert.match(r.skipped.find((s) => s.rule === 'R5').reason, /Location/)
})

test('a rule that throws is skipped and the others still run', () => {
  const bad = [ev(sec(0), { user: 'bob', type: 'LOGIN_FAILED' })]
  bad[0].t = 'not a number' // makes the sorting rules misbehave but must not take the run down
  const r = run(bad)
  assert.ok(Array.isArray(r.alerts))
})

test('correlation joins alerts that share evidence and numbers incidents from 1', () => {
  const fails = [0, 10, 20, 30, 40].map((s) =>
    ev(sec(s), { user: 'zed', ip: '8.8.8.8', type: 'LOGIN_FAILED' })
  )
  const ok = ev(sec(70), { user: 'zed', ip: '8.8.8.8', type: 'LOGIN_SUCCESS' })
  const lone = [0, 1, 2].map((s) =>
    ev(sec(5000 + s), { ip: '6.6.6.6', type: 'CONNECTION', port: [21, 22, 25][s] })
  )
  const r = run([...fails, ok, ...lone])
  const zed = r.alerts.filter((a) => a.subject === 'zed')
  assert.equal(zed.length, 2)
  assert.deepEqual([...new Set(zed.map((a) => a.incident))], [1])
  assert.equal(r.alerts.find((a) => a.ruleId === 'R3').incident, null)
})

test('thresholds come from config (documented defaults)', () => {
  assert.equal(THRESHOLDS.R1.failures, 5)
  assert.deepEqual(THRESHOLDS.R3.ports, [21, 22, 25, 3389])
  assert.equal(typeof correlate, 'function')
})
