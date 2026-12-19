// Large-log generator: big, busy security logs that make every screen of Analog look lived-in.
// Usage: node scripts/generate-large-logs.mjs [--sizes 100000,500000,1000000] [--out sample-data/large-logs]
//                                       [--seed 21] [--check]
//
// What is in a file
//  - Normal traffic: staff in 19 offices on 4 continents, each working local office hours
//    (so the weekday/hour heatmap fills a broad band), service accounts, servers, and
//    background noise from the internet. None of it trips a rule.
//  - Planted attacks of all 8 kinds, spread over the whole period, hitting a few "popular"
//    accounts and coming from a few repeat-offender addresses so the rankings are not flat.
//    Several are chains (scan then brute force, guessed password then restricted files)
//    that the analyzer joins into incidents.
//  - Exactly the number of rows asked for. Same seed, same file.
// With --check each file is parsed and analysed with the app's own code and a summary is printed.
import { closeSync, mkdirSync, openSync, readFileSync, statSync, writeSync } from 'node:fs'
import { join } from 'node:path'

const DAY = 86400000
const HOUR = 3600000
const MIN = 60000
const START = Date.UTC(2026, 10, 2) // Monday 2 November 2026

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const sizes = opt('sizes', '100000,500000,1000000').split(',').map(Number).filter(Boolean)
const outDir = opt('out', 'sample-data/large-logs')
const seed = Number(opt('seed', 21))

// ---------------------------------------------------------------------------------------------
// plans: how long a file covers and how many accounts it has
// ---------------------------------------------------------------------------------------------
const PLAN = {
  100000: { days: 14, people: 90 },
  500000: { days: 30, people: 160 },
  1000000: { days: 60, people: 240 }
}
const planFor = (rows) =>
  PLAN[rows] || {
    days: Math.min(60, Math.max(14, Math.round(rows / 16000))),
    people: Math.min(260, Math.max(60, Math.round(rows / 4200)))
  }
const labelFor = (rows) =>
  rows >= 1000000 && rows % 1000000 === 0 ? `${rows / 1000000}m` : `${Math.round(rows / 1000)}k`

// ---------------------------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------------------------
function mulberry32(s) {
  let a = s >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const csv = (v) => {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const stamp = (t) => new Date(t).toISOString().slice(0, 19).replace('T', ' ')

// ---------------------------------------------------------------------------------------------
// world data
// ---------------------------------------------------------------------------------------------
const FIRST = `aarav aditi akash ananya anil anita arjun ayesha bhavna chetan deepak divya farhan gaurav harsh
isha jatin kabir karan kavita lata manish meera mohit naveen neha nikhil nisha omkar pooja prakash priya
rahul rajesh rohan ritu sanjay sneha swati tarun uday varun vikram vivek yash zoya
alice ben chloe daniel emma felix grace henry iris jack kate liam mia noah olivia paul ruth sam tom
lukas sofia mateo yuki wei li hana omar leila`.split(/\s+/)
const LAST = `agarwal bhatt bose chopra desai dubey gupta iyer jain joshi kapoor khanna kulkarni malhotra mehta menon
mishra nair patel pillai rao reddy saxena sethi shah sharma singh sinha thakur tiwari vaidya verma vora yadav
anderson brown clark davis evans foster green hall jones king lewis miller nguyen parker quinn smith taylor
walker young zhang tanaka muller rossi garcia`.split(/\s+/)

// name, share of staff, UTC offset in hours (November)
const OFFICES = [
  ['Indore, IN', 12, 5.5],
  ['Bhopal, IN', 7, 5.5],
  ['Pune, IN', 13, 5.5],
  ['Delhi, IN', 10, 5.5],
  ['Mumbai, IN', 10, 5.5],
  ['Bengaluru, IN', 9, 5.5],
  ['Hyderabad, IN', 5, 5.5],
  ['Chennai, IN', 3, 5.5],
  ['Kolkata, IN', 2, 5.5],
  ['Ahmedabad, IN', 2, 5.5],
  ['London, GB', 5, 0],
  ['Frankfurt, DE', 4, 1],
  ['Dubai, AE', 3, 4],
  ['Singapore, SG', 4, 8],
  ['Sydney, AU', 2, 11],
  ['New York, US', 4, -5],
  ['Toronto, CA', 2, -5],
  ['San Francisco, US', 3, -8],
  ['Tokyo, JP', 2, 9]
]

// where attackers come from, with a rough share each
const ATTACK_PLACES = [
  ['Moscow, RU', 10],
  ['Beijing, CN', 9],
  ['Shanghai, CN', 5],
  ['Lagos, NG', 5],
  ['Sao Paulo, BR', 5],
  ['Tehran, IR', 4],
  ['Hanoi, VN', 4],
  ['Bucharest, RO', 4],
  ['Amsterdam, NL', 4],
  ['Istanbul, TR', 3],
  ['Jakarta, ID', 3],
  ['Karachi, PK', 3],
  ['Manila, PH', 2],
  ['Cairo, EG', 2],
  ['Bogota, CO', 2],
  ['Johannesburg, ZA', 2],
  ['Seoul, KR', 3],
  ['Mexico City, MX', 2],
  ['Warsaw, PL', 3],
  ['Kyiv, UA', 3],
  ['Minsk, BY', 2],
  ['Dhaka, BD', 2],
  ['Nairobi, KE', 1],
  ['Unknown', 3]
]
// places an account is "suddenly" seen from in the impossible-travel cases
const FAR_PLACES = [
  'Frankfurt, DE',
  'Singapore, SG',
  'Amsterdam, NL',
  'Sao Paulo, BR',
  'Dubai, AE',
  'London, GB',
  'New York, US',
  'Tokyo, JP',
  'Sydney, AU',
  'Johannesburg, ZA',
  'Toronto, CA'
]

const DEPTS = {
  finance: [
    'q1-budget.xlsx',
    'q2-budget.xlsx',
    'q3-forecast.xlsx',
    'invoices-october.pdf',
    'invoices-november.pdf',
    'ledger-2026.xlsx',
    'vendor-payments.xlsx',
    'audit-notes.docx',
    'tax-summary.pdf',
    'expense-claims.xlsx',
    'cashflow.xlsx',
    'budget-review-slides.pptx'
  ],
  hr: [
    'policy-2026.pdf',
    'leave-calendar.xlsx',
    'onboarding-checklist.docx',
    'org-chart.pdf',
    'handbook.pdf',
    'hiring-plan.xlsx',
    'training-schedule.xlsx',
    'benefits-guide.pdf'
  ],
  engineering: [
    'design-notes.md',
    'release-plan.docx',
    'architecture.drawio',
    'runbook-deploy.md',
    'runbook-oncall.md',
    'api-spec-v2.yaml',
    'sprint-board.xlsx',
    'postmortem-oct.md',
    'capacity-plan.xlsx',
    'security-review.docx',
    'roadmap-q4.pptx',
    'test-report.html',
    'schema-changes.sql'
  ],
  sales: [
    'pipeline.xlsx',
    'proposal-acme.docx',
    'proposal-globex.docx',
    'pricing-2026.pdf',
    'quota-tracker.xlsx',
    'customer-list.xlsx',
    'case-study.pdf',
    'renewals.xlsx'
  ],
  legal: ['templates.zip', 'nda-standard.docx', 'contract-review.docx', 'compliance-checklist.xlsx', 'ip-register.xlsx'],
  marketing: ['campaign-plan.pptx', 'brand-guide.pdf', 'launch-assets.zip', 'web-analytics.xlsx', 'newsletter-draft.docx'],
  support: ['ticket-export.csv', 'escalations.xlsx', 'knowledge-base.zip', 'sla-report.pdf', 'macros.docx']
}
const DEPT_NAMES = Object.keys(DEPTS)
const DEPT_WEIGHT = [2, 1, 5, 3, 1, 1, 3]
const OPS_FILES = ['roster.xlsx', 'shift-handover.docx', 'incident-log.xlsx', 'vendor-contacts.xlsx', 'site-checklist.pdf']
const filePool = [
  ...DEPT_NAMES.map((d) => [d, DEPTS[d].map((f) => `/srv/share/${d}/${f}`)]),
  ['operations', OPS_FILES.map((f) => `C:\\Shares\\Operations\\${f}`)]
]

const SERVERS = [
  ['srv-app-01', '10.0.0.5', 'systemd'],
  ['srv-app-02', '10.0.0.6', 'systemd'],
  ['srv-db-01', '10.0.0.12', 'systemd'],
  ['srv-db-02', '10.0.0.13', 'systemd'],
  ['srv-web-01', '10.0.0.20', 'systemd'],
  ['srv-web-02', '10.0.0.21', 'systemd'],
  ['srv-web-03', '10.0.0.22', 'systemd'],
  ['srv-files-01', '10.0.0.30', 'EventLog'],
  ['srv-ad-01', '10.0.0.31', 'EventLog']
]
const SVC_ACCOUNTS = [
  ['svc_backup', '10.0.0.40', 'sshd'],
  ['svc_monitor', '10.0.0.41', 'sshd'],
  ['svc_deploy', '10.0.0.42', 'sshd'],
  ['svc_ci', '10.0.0.43', 'sshd'],
  ['svc_etl', '10.0.0.44', 'fileserver']
]
const GENERIC_NAMES = ['admin', 'root', 'administrator', 'test', 'oracle', 'postgres', 'ubuntu', 'guest', 'support', 'user']
const RESTRICTED = [
  '/etc/shadow',
  '/etc/passwd',
  '/etc/sudoers',
  '/root/.ssh/id_rsa',
  'C:\\Secrets\\payroll.xlsx',
  'C:\\Secrets\\vault-export.kdbx',
  'C:\\Windows\\System32\\config\\SAM',
  'C:\\Windows\\NTDS\\ntds.dit'
]
const NORMAL_PORTS = [
  [443, 40],
  [80, 14],
  [53, 12],
  [8443, 5],
  [8080, 5],
  [3306, 6],
  [5432, 6],
  [22, 3],
  [25, 3],
  [445, 4],
  [993, 2]
]
const NOISE_PORTS = [80, 443, 8080, 23, 445, 1433, 3306, 5900, 8443, 9200, 6379, 1723]
const API_PATHS = ['/api/v2/orders', '/api/v2/search', '/api/v1/session', '/api/v2/reports', '/api/v1/users', '/healthz']

// ---------------------------------------------------------------------------------------------
// generator
// ---------------------------------------------------------------------------------------------
function generate(rows, { days, people: peopleCount }) {
  const rand = mulberry32(seed * 7919 + rows)
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1))
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const chance = (p) => rand() < p
  const gauss = () => {
    let s = 0
    for (let i = 0; i < 6; i++) s += rand()
    return (s - 3) / 0.7071 // roughly N(0,1)
  }
  const picker = (weights) => {
    const cum = []
    let sum = 0
    for (const w of weights) cum.push((sum += w))
    return () => {
      const x = rand() * sum
      let lo = 0
      let hi = cum.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (cum[mid] < x) lo = mid + 1
        else hi = mid
      }
      return lo
    }
  }
  const zipf = (n, s = 1) => picker(Array.from({ length: n }, (_, i) => 1 / (i + 1) ** s))

  const END = START + days * DAY
  const lines = []
  const add = (t, user, ip, service, type, message, port = '', file = '', loc = '') => {
    t = Math.floor(t / 1000) * 1000
    if (t < START || t >= END) return
    lines.push([t, `${stamp(t)},${user},${ip},${service},${csv(message)},${type},${port},${csv(file)},${csv(loc)}`])
  }

  // ---- staff -------------------------------------------------------------------------------
  const officeAt = picker(OFFICES.map((o) => o[1]))
  const names = new Set()
  const people = []
  for (let i = 0; people.length < peopleCount; i++) {
    const user = `${pick(FIRST)}.${pick(LAST)}`
    if (names.has(user)) continue
    names.add(user)
    const o = officeAt()
    const n = people.length
    people.push({
      user,
      city: OFFICES[o][0],
      tz: OFFICES[o][2],
      home: `10.${20 + o}.${Math.floor(n / 200)}.${10 + (n % 200)}`,
      vpn: `10.99.${Math.floor(n / 200)}.${50 + (n % 200)}`,
      weight: Math.exp(gauss() * 0.6),
      dept: DEPT_NAMES[picker(DEPT_WEIGHT)()]
    })
  }
  const personAt = picker(people.map((p) => p.weight))
  const targetAt = zipf(people.length, 0.8) // who attackers keep going after
  const targets = [...people].sort(() => rand() - 0.5)
  const target = () => targets[targetAt()]

  // ---- attackers ----------------------------------------------------------------------------
  const placeAt = picker(ATTACK_PLACES.map((p) => p[1]))
  const OCTETS = [45, 61, 79, 91, 103, 110, 117, 138, 146, 154, 176, 185, 193, 194, 195, 196, 200, 201, 212, 213, 218, 222]
  const freshAttacker = () => ({
    ip: `${pick(OCTETS)}.${int(1, 254)}.${int(1, 254)}.${int(2, 253)}`,
    place: ATTACK_PLACES[placeAt()][0]
  })
  const repeatOffenders = [{ ip: '185.220.101.4', place: 'Moscow, RU' }, ...Array.from({ length: 15 }, freshAttacker)]
  const noisePool = Array.from({ length: 320 }, freshAttacker)
  const offenderAt = zipf(repeatOffenders.length, 1.1)
  // 55% of the time it is someone we have seen before
  const attacker = () => (chance(0.55) ? repeatOffenders[offenderAt()] : freshAttacker())

  // ---- messages ----------------------------------------------------------------------------
  const loginMsg = (service, ok, user, ip, invalid = false) => {
    if (service === 'vpn-gateway')
      return ok ? `VPN session established for ${user} from ${ip}` : `VPN authentication failed for ${user} from ${ip}`
    if (service === 'webapp-sso')
      return ok
        ? `SSO sign-in succeeded for ${user}`
        : `SSO sign-in failed for ${user} (${pick(['bad password', 'MFA timeout', 'bad password'])})`
    if (ok) return `Accepted ${chance(0.35) ? 'publickey' : 'password'} for ${user} from ${ip}`
    return invalid ? `Failed password for invalid user ${user} from ${ip}` : `Failed password for ${user} from ${ip}`
  }
  const portFor = (service) => (service === 'sshd' ? 22 : '')

  // times for attacks: most at night (UTC 17:00 to 04:00), some at any hour
  const attackTime = (marginMin = 30) => {
    const day = int(0, days - 1)
    const hour = chance(0.6) ? (17 + int(0, 10)) % 24 : int(0, 23)
    let t = START + day * DAY + hour * HOUR + int(0, 3599) * 1000
    t = Math.max(START + HOUR, Math.min(t, END - marginMin * MIN))
    return t
  }

  // ===========================================================================================
  // planted attacks
  // ===========================================================================================
  const per = (rate, min = 1) => Math.max(min, Math.round(rate * days))
  const avgPerMin = rows / (days * 1440)

  // R3: port scan across the watched ports
  const scan = (t0, who, dest) => {
    const watched = [21, 22, 25, 3389]
    const extras = [80, 443, 3306, 8080, 5900].filter(() => chance(0.4))
    const ports = [...watched.slice(0, int(3, 4)), ...extras].sort(() => rand() - 0.5)
    ports.forEach((port, k) => {
      add(t0 + k * int(4, 18) * 1000, '', who.ip, 'firewall', 'CONNECTION',
        `Inbound connection from ${who.ip} to ${dest}:${port}`, port, '', who.place)
    })
    return t0 + ports.length * 18000
  }
  // R1: someone guesses passwords on one account, never gets in
  const bruteForce = (t0, victim, who, { service = 'sshd', n = int(6, 22) } = {}) => {
    const invalid = !victim.city
    for (let i = 0; i < n; i++) {
      add(t0 + i * int(12, 45) * 1000 + i * 3000, victim.user, who.ip, service, 'LOGIN_FAILED',
        loginMsg(service, false, victim.user, who.ip, invalid), portFor(service), '', who.place)
    }
    return t0 + n * 40000
  }
  const victimAny = () => {
    const x = rand()
    if (x < 0.62) return target()
    if (x < 0.8) {
      const [user, ip] = pick(SVC_ACCOUNTS)
      return { user, ip, city: 'Mumbai, IN' }
    }
    return { user: pick(GENERIC_NAMES), city: '' }
  }
  for (let i = 0; i < per(0.55); i++) {
    const v = victimAny()
    bruteForce(attackTime(), v, attacker(), { service: pick(['sshd', 'sshd', 'vpn-gateway', 'webapp-sso']) })
  }

  // R1 + R2 (+ R7, R5): the guesses work, the attacker looks around, the real user turns up
  for (let i = 0; i < per(0.4); i++) {
    const v = target()
    const who = attacker()
    const service = pick(['vpn-gateway', 'vpn-gateway', 'sshd', 'webapp-sso'])
    let t0 = attackTime(90)
    // often the attacker maps the network first, then guesses
    if (service === 'sshd' && chance(0.6)) t0 = scan(t0, who, `10.0.0.${int(2, 40)}`) + int(5, 25) * 1000
    const nFail = int(4, 9)
    for (let k = 0; k < nFail; k++) {
      add(t0 + k * int(25, 55) * 1000, v.user, who.ip, service, 'LOGIN_FAILED',
        loginMsg(service, false, v.user, who.ip), portFor(service), '', who.place)
    }
    const tIn = t0 + nFail * 55000 + int(5, 40) * 1000
    add(tIn, v.user, who.ip, service, 'LOGIN_SUCCESS', loginMsg(service, true, v.user, who.ip),
      portFor(service), '', who.place)
    if (chance(0.55)) {
      const n = int(1, 3)
      const used = new Set()
      for (let k = 0; k < n; k++) {
        let f = pick(RESTRICTED)
        while (used.has(f)) f = pick(RESTRICTED)
        used.add(f)
        add(tIn + (int(3, 9) + k * int(2, 6)) * MIN, v.user, who.ip, 'fileserver', 'FILE_ACCESS',
          `${v.user} opened ${f}`, '', f, who.place)
      }
    }
    if (chance(0.3)) {
      add(tIn + int(6, 20) * MIN, v.user, v.home, 'vpn-gateway', 'LOGIN_SUCCESS',
        loginMsg('vpn-gateway', true, v.user, v.home), '', '', v.city)
    }
  }

  // password spray: one address, many accounts, a failure or two each (no rule fires on this)
  for (let i = 0; i < per(0.4); i++) {
    const who = attacker()
    const t0 = attackTime(90)
    const n = int(10, Math.min(40, people.length))
    const chosen = [...people].sort(() => rand() - 0.5).slice(0, n)
    chosen.forEach((p, k) => {
      for (let j = 0; j < int(1, 2); j++) {
        add(t0 + k * int(30, 90) * 1000 + j * 20000, p.user, who.ip, 'webapp-sso', 'LOGIN_FAILED',
          loginMsg('webapp-sso', false, p.user, who.ip), '', '', who.place)
      }
    })
  }

  for (let i = 0; i < per(0.45); i++) {
    scan(attackTime(), attacker(), `10.0.0.${int(2, 40)}`)
  }

  // R3 + R1: scan, then brute force the SSH it found (one incident)
  for (let i = 0; i < per(0.28); i++) {
    const who = attacker()
    const v = chance(0.7) ? target() : { user: pick(GENERIC_NAMES), city: '' }
    const t0 = attackTime(40)
    const end = scan(t0, who, `10.0.0.${int(2, 40)}`)
    bruteForce(end + int(5, 25) * 1000, v, who, { service: 'sshd', n: int(7, 20) })
  }

  // R5: impossible travel
  for (let i = 0; i < per(0.45); i++) {
    const p = target()
    const t0 = attackTime(60)
    const far = pick(FAR_PLACES.filter((c) => c !== p.city))
    add(t0, p.user, p.home, 'vpn-gateway', 'LOGIN_SUCCESS', loginMsg('vpn-gateway', true, p.user, p.home), '', '', p.city)
    add(t0 + int(4, 26) * MIN, p.user, p.vpn, 'vpn-gateway', 'LOGIN_SUCCESS',
      loginMsg('vpn-gateway', true, p.user, p.vpn), '', '', far)
  }

  // R6: one account, many addresses, same city (so R5 stays quiet)
  for (let i = 0; i < per(0.45); i++) {
    const p = pick(people)
    const t0 = attackTime(80)
    const n = int(3, 5)
    const spare = [`172.16.${int(1, 30)}.${int(2, 250)}`, `192.168.${int(1, 60)}.${int(2, 250)}`, p.vpn, `10.20.${int(40, 90)}.${int(2, 250)}`, p.home]
    for (let k = 0; k < n; k++) {
      const ip = spare[k]
      const service = ip === p.vpn ? 'vpn-gateway' : 'sshd'
      add(t0 + k * int(4, 12) * MIN, p.user, ip, service, 'LOGIN_SUCCESS', loginMsg(service, true, p.user, ip),
        '', '', p.city)
    }
  }

  // R7: someone reads files they have no business with
  for (let i = 0; i < per(0.2); i++) {
    const insider = chance(0.5)
    const p = insider ? pick(people) : { user: pick(['temp.contractor', 'intern.guest', 'vendor.audit', 'temp.support']), home: `10.20.${int(90, 99)}.${int(10, 240)}`, city: 'Indore, IN' }
    const t0 = attackTime(80)
    const n = int(2, 4)
    const used = new Set()
    for (let k = 0; k < n; k++) {
      let f = pick(RESTRICTED)
      while (used.has(f)) f = pick(RESTRICTED)
      used.add(f)
      add(t0 + k * int(1, 5) * MIN, p.user, p.home, 'fileserver', 'FILE_ACCESS', `${p.user} opened ${f}`, '', f, p.city)
    }
  }

  // R4: a burst of traffic far above the normal rate
  const spikeSize = () => Math.round(Math.max(260, avgPerMin * int(22, 70)))
  for (let i = 0; i < per(0.32, 2); i++) {
    const kind = pick(['api', 'api', 'dns', 'login'])
    const minutes = int(1, 3)
    const t0 = Math.floor(attackTime(20) / MIN) * MIN
    if (kind === 'login') {
      // a botnet hammering common usernames: R4 for the volume, R1 for each name
      const nNames = int(4, 7)
      const nameList = [...GENERIC_NAMES].sort(() => rand() - 0.5).slice(0, nNames)
      // every name is tried from its own one or two addresses, so R6 stays out of it
      const botnet = nameList.map(() => Array.from({ length: int(1, 2) }, freshAttacker))
      const total = spikeSize() * minutes
      for (let k = 0; k < total; k++) {
        const name = nameList[k % nNames]
        const b = pick(botnet[k % nNames])
        const service = k % 3 ? 'sshd' : 'vpn-gateway'
        add(t0 + Math.floor((k / total) * minutes * 60000), name, b.ip, service, 'LOGIN_FAILED',
          loginMsg(service, false, name, b.ip, service === 'sshd'), portFor(service), '', b.place)
      }
    } else if (kind === 'dns') {
      const total = spikeSize() * minutes
      const who = attacker()
      for (let k = 0; k < total; k++) {
        add(t0 + Math.floor((k / total) * minutes * 60000), '', who.ip, 'dns-resolver', 'CONNECTION',
          `DNS query burst from ${who.ip}`, 53, '', who.place)
      }
    } else {
      const bots = Array.from({ length: int(1, 6) }, attacker)
      const total = spikeSize() * minutes
      for (let k = 0; k < total; k++) {
        const b = pick(bots)
        add(t0 + Math.floor((k / total) * minutes * 60000), '', b.ip, 'api-gateway', 'CONNECTION',
          `${pick(['GET', 'POST', 'GET'])} ${pick(API_PATHS)} 429 from ${b.ip}`, 443, '', b.place)
      }
    }
  }

  // R8: crashes, restarts, and planned maintenance that must stay quiet
  const crashLines = (name) => [
    `Unexpected shutdown: power loss detected on ${name}`,
    `Kernel panic - not syncing: fatal exception on ${name}`,
    `System crash (bugcheck 0x0000009F) on ${name}`,
    `Forced shutdown by watchdog on ${name}`,
    `Unexpected shutdown: unclean filesystem on ${name}`
  ]
  const crashTime = () => {
    for (;;) {
      const t = attackTime(60)
      const d = Math.floor((t - START) / DAY)
      const h = Math.floor(((t - START) % DAY) / HOUR)
      if (!(d % 7 === 6 && h < 5)) return t // keep clear of Sunday maintenance
    }
  }
  for (let i = 0; i < per(0.34); i++) {
    const [name, ip, svc] = pick(SERVERS)
    const t = crashTime()
    add(t, '', ip, svc, 'SHUTDOWN', pick(crashLines(name)))
    add(t + int(2, 12) * MIN, '', ip, svc, 'RESTART', `System restarted after unexpected shutdown on ${name}`)
  }
  for (let i = 0; i < per(0.07); i++) {
    const [name, ip, svc] = pick(SERVERS)
    add(crashTime(), '', ip, svc, 'SHUTDOWN', pick(crashLines(name)))
  }
  for (let i = 0; i < per(0.07); i++) {
    const [name, ip, svc] = pick(SERVERS)
    add(crashTime(), '', ip, svc, 'RESTART', `System recovered from kernel panic on ${name}`)
  }
  for (let d = 6; d < days; d += 7) {
    const picked = [...SERVERS].sort(() => rand() - 0.5).slice(0, int(2, 4))
    picked.forEach(([name, ip, svc], k) => {
      const t0 = START + d * DAY + (60 + k * 25 + int(0, 8)) * MIN
      add(t0, '', ip, svc, 'SHUTDOWN_GRACEFUL', `Planned shutdown for maintenance on ${name}`)
      add(t0 + int(20, 60) * 1000, '', ip, svc, 'SHUTDOWN', `System going down for maintenance on ${name}`)
      add(t0 + int(2, 5) * MIN, '', ip, svc, 'RESTART', `System restarted after planned maintenance on ${name}`)
    })
  }

  const planted = lines.length
  if (planted > rows * 0.6) throw new Error(`${rows} rows is too few for ${days} days of attacks`)

  // ===========================================================================================
  // normal traffic
  // ===========================================================================================
  // office hours in local time, as a share of the day
  const LOCAL = [2, 1.5, 1, 1, 1, 2, 5, 14, 45, 85, 100, 100, 70, 85, 100, 100, 90, 65, 30, 12, 7, 5, 4, 3]
  const hourAt = picker(LOCAL)
  const files = (p) => {
    const own = filePool.find((f) => f[0] === p.dept) || filePool[2]
    const pool = chance(0.12) ? pick(filePool)[1] : own[1]
    return pool[Math.floor(rand() ** 1.7 * pool.length)]
  }
  const portAt = picker(NORMAL_PORTS.map((p) => p[1]))
  const humanTime = (p) => {
    for (;;) {
      const localDay = int(0, days)
      if (localDay % 7 >= 5 && !chance(0.1)) continue
      const t = START + localDay * DAY + hourAt() * HOUR + int(0, 3599) * 1000 - p.tz * HOUR
      if (t >= START && t < END) return t
    }
  }
  const flatTime = () => START + Math.floor(rand() * days * DAY)

  const human = () => {
    const p = people[personAt()]
    const t = humanTime(p)
    const useVpn = chance(0.22)
    const ip = useVpn ? p.vpn : p.home
    const k = rand()
    if (k < 0.1) {
      const service = useVpn ? 'vpn-gateway' : pick(['sshd', 'sshd', 'webapp-sso'])
      // the odd mistyped password, never enough to look like guessing
      const typos = chance(0.07) ? (chance(0.15) ? 2 : 1) : 0
      for (let j = typos; j > 0; j--) {
        add(t - j * int(8, 40) * 1000, p.user, ip, service, 'LOGIN_FAILED', loginMsg(service, false, p.user, ip),
          portFor(service), '', p.city)
      }
      add(t, p.user, ip, service, 'LOGIN_SUCCESS', loginMsg(service, true, p.user, ip), portFor(service), '', p.city)
      if (chance(0.75)) {
        add(t + int(25, 480) * MIN, p.user, ip, service, 'LOGOUT', `Session closed for ${p.user}`, '', '', p.city)
      }
    } else if (k < 0.4) {
      const f = files(p)
      const verb = pick(['opened', 'opened', 'opened', 'saved', 'downloaded'])
      add(t, p.user, ip, 'fileserver', 'FILE_ACCESS', `${p.user} ${verb} ${f}`, '', f, p.city)
    } else if (k < 0.93) {
      const port = NORMAL_PORTS[portAt()][0]
      const dest = `10.0.0.${int(2, 45)}`
      const denied = chance(0.03)
      add(t, p.user, ip, 'firewall', 'CONNECTION', `Connection from ${ip} to ${dest}:${denied ? 23 : port} ${denied ? 'denied' : 'allowed'}`,
        denied ? 23 : port, '', p.city)
    } else {
      const path = pick(API_PATHS)
      add(t, p.user, ip, 'api-gateway', 'CONNECTION', `${pick(['GET', 'GET', 'POST'])} ${path} ${pick([200, 200, 200, 201, 204])}`, 443, '', p.city)
    }
  }
  const machine = () => {
    const t = flatTime()
    const k = rand()
    if (k < 0.5) {
      const [user, ip, service] = pick(SVC_ACCOUNTS)
      if (service === 'fileserver') {
        const f = pick(filePool)[1]
        const file = pick(f)
        add(t, user, ip, service, 'FILE_ACCESS', `${user} read ${file}`, '', file, 'Mumbai, IN')
      } else if (chance(0.25)) {
        add(t, user, ip, service, 'LOGIN_SUCCESS', loginMsg('sshd', true, user, ip), 22, '', 'Mumbai, IN')
      } else {
        add(t, user, ip, 'firewall', 'CONNECTION', `Connection from ${ip} to 10.0.0.${int(2, 40)}:${pick([5432, 3306, 443])} allowed`,
          pick([5432, 3306, 443]), '', 'Mumbai, IN')
      }
    } else {
      const [, ip] = pick(SERVERS)
      const port = pick([5432, 3306, 6379, 9200, 443, 443])
      add(t, '', ip, 'firewall', 'CONNECTION', `Connection from ${ip} to 10.0.0.${int(2, 40)}:${port} allowed`, port)
    }
  }
  const noise = () => {
    const who = noisePool[Math.floor(rand() ** 1.4 * noisePool.length)]
    const port = pick(NOISE_PORTS)
    add(flatTime(), '', who.ip, 'firewall', 'CONNECTION', `Connection from ${who.ip} to 10.0.0.${int(2, 40)}:${port} blocked`,
      port, '', who.place)
  }

  while (lines.length < rows) {
    const k = rand()
    if (k < 0.88) human()
    else if (k < 0.945) machine()
    else noise()
  }
  lines.length = rows // the last bundle may overshoot by a row or two

  lines.sort((a, b) => a[0] - b[0])
  return { lines, planted, people: people.length, days }
}

// ---------------------------------------------------------------------------------------------
// output
// ---------------------------------------------------------------------------------------------
function write(file, lines) {
  const fd = openSync(file, 'w')
  writeSync(fd, 'Timestamp,User,ClientIP,Service,Message,EventType,DestinationPort,FilePath,Location\n')
  const CHUNK = 20000
  for (let i = 0; i < lines.length; i += CHUNK) {
    let s = ''
    const stop = Math.min(i + CHUNK, lines.length)
    for (let j = i; j < stop; j++) s += lines[j][1] + '\n'
    writeSync(fd, s)
  }
  closeSync(fd)
}

async function check(file) {
  const { parseCsv } = await import('../src/main/parser.js')
  const { analyze } = await import('../src/main/analyzer.js')
  const text = readFileSync(file, 'utf8')
  const parsed = parseCsv(text)
  if (!parsed.ok) throw new Error(parsed.error)
  parsed.events.forEach((e, i) => (e.id = i + 1))
  const { alerts, skipped } = analyze(parsed.events, parsed.nonEmpty)
  const by = (key) => {
    const m = {}
    for (const a of alerts) m[a[key]] = (m[a[key]] || 0) + 1
    return Object.entries(m)
      .sort()
      .map(([k, n]) => `${k}:${n}`)
      .join(' ')
  }
  const incidents = new Set(alerts.map((a) => a.incident).filter(Boolean)).size
  const subjects = new Set(alerts.map((a) => a.subject)).size
  console.log(
    `  parsed ${parsed.events.length} rows, ${parsed.rejectedCount} rejected, ${skipped.length} rules skipped\n` +
      `  ${alerts.length} alerts in ${incidents} incidents, ${subjects} distinct subjects\n` +
      `  by rule     ${by('ruleId')}\n  by severity ${by('severity')}`
  )
}

mkdirSync(outDir, { recursive: true })
for (const rows of sizes) {
  const t0 = performance.now()
  const plan = planFor(rows)
  const { lines, planted, people, days } = generate(rows, plan)
  const file = join(outDir, `security-log-${labelFor(rows)}.csv`)
  write(file, lines)
  const mb = (statSync(file).size / 1048576).toFixed(1)
  console.log(
    `${file}: ${lines.length} rows, ${days} days, ${people} accounts, ${planted} planted, ${mb} MB, ${((performance.now() - t0) / 1000).toFixed(1)} s`
  )
  if (args.includes('--check')) await check(file)
}
