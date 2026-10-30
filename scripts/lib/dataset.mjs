// Synthetic security-log generator. Deterministic for a given seed.
// Normal traffic is generated so that none of the 8 rules fire on it, then
// exactly one example of each attack is planted and listed in `truth`.

export const HEADER = [
  'Timestamp',
  'User',
  'ClientIP',
  'Service',
  'Message',
  'EventType',
  'DestinationPort',
  'FilePath',
  'Location'
]

const DAY = 86400000
const START = Date.UTC(2026, 2, 2) // Monday 2 March 2026

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const USERS = [
  'aarav.joshi',
  'anita.sharma',
  'vikram.singh',
  'neha.kapoor',
  'rohan.verma',
  'priya.nair',
  'karan.mehta',
  'divya.rao',
  'arjun.patel',
  'sneha.iyer',
  'manish.gupta',
  'pooja.desai',
  'rahul.khanna',
  'kavita.menon',
  'sanjay.mishra',
  'ritu.agarwal',
  'amit.tiwari',
  'nisha.pillai',
  'deepak.yadav',
  'swati.bose',
  'harsh.vora',
  'meera.reddy',
  'tarun.jain',
  'isha.malhotra',
  'varun.sethi',
  'lata.chopra',
  'yash.thakur',
  'bhavna.shah'
]
const OFFICES = ['Indore, IN', 'Bhopal, IN', 'Pune, IN', 'Delhi, IN', 'Mumbai, IN']
const SHARES = [
  '/srv/share/finance/q1-budget.xlsx',
  '/srv/share/finance/invoices-march.pdf',
  '/srv/share/hr/policy-2026.pdf',
  '/srv/share/engineering/design-notes.md',
  '/srv/share/engineering/release-plan.docx',
  'C:\\Shares\\Operations\\roster.xlsx',
  'C:\\Shares\\Operations\\shift-handover.docx',
  '/srv/share/legal/templates.zip'
]
const NORMAL_PORTS = [80, 443, 443, 443, 53, 8080, 8443, 3306, 5432, 22, 25] // only 22 and 25 are "watched"

export function generateDataset({ rows = 20000, seed = 7 } = {}) {
  const rand = mulberry32(seed)
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const days = Math.min(90, Math.max(13, Math.round(rows / 1500)))

  const people = USERS.map((user, i) => ({
    user,
    home: `10.20.${i + 1}.${10 + i}`,
    vpn: `10.99.${i + 1}.${50 + i}`,
    city: OFFICES[i % OFFICES.length]
  }))

  const out = []
  const add = (t, f) =>
    out.push({
      t,
      user: '',
      ip: '',
      service: '',
      message: '',
      type: '',
      port: '',
      filePath: '',
      location: '',
      ...f
    })

  // ---- planted attacks ---------------------------------------------------
  const at = (day, h, m, s = 0) =>
    START + Math.min(day, days - 1) * DAY + ((h * 60 + m) * 60 + s) * 1000
  const truth = []

  // R1: brute force on a service account, never succeeds
  {
    const ip = '198.51.100.9'
    const t0 = at(3, 2, 10, 11)
    for (let i = 0; i < 7; i++) {
      add(t0 + i * 25000, {
        user: 'svc_backup',
        ip,
        service: 'sshd',
        type: 'LOGIN_FAILED',
        location: 'Unknown',
        message: `Failed password for svc_backup from ${ip}`
      })
    }
    truth.push({ rules: ['R1'], subject: 'svc_backup', note: '7 failures, no success' })
  }
  // R1 + R2: guessing that ends in a successful login
  {
    const ip = '185.220.101.4'
    const t0 = at(5, 3, 42, 5)
    for (let i = 0; i < 6; i++) {
      add(t0 + i * 40000, {
        user: 'anita.sharma',
        ip,
        service: 'vpn-gateway',
        type: 'LOGIN_FAILED',
        location: 'Moscow, RU',
        message: `Authentication failure for anita.sharma from ${ip}`
      })
    }
    add(t0 + 6 * 40000 + 15000, {
      user: 'anita.sharma',
      ip,
      service: 'vpn-gateway',
      type: 'LOGIN_SUCCESS',
      location: 'Moscow, RU',
      message: `Accepted password for anita.sharma from ${ip}`
    })
    truth.push({ rules: ['R1', 'R2'], subject: 'anita.sharma', note: '6 failures then success' })
  }
  // R3: scan across the four watched ports
  {
    const ip = '203.0.113.77'
    const t0 = at(6, 14, 20, 0)
    ;[21, 22, 25, 3389].forEach((port, i) => {
      add(t0 + i * 20000, {
        ip,
        service: 'firewall',
        type: 'CONNECTION',
        port,
        location: 'Unknown',
        message: `Inbound connection from ${ip} to 10.0.0.5:${port}`
      })
    })
    truth.push({ rules: ['R3'], subject: ip, note: 'ports 21, 22, 25, 3389 in 60 s' })
  }
  // R4: sudden burst of traffic from one gateway
  {
    const t0 = at(8, 11, 7, 0)
    for (let i = 0; i < 420; i++) {
      add(t0 + Math.floor((i / 420) * 59000), {
        ip: '10.30.4.9',
        service: 'api-gateway',
        type: 'CONNECTION',
        port: 443,
        message: `Request burst from 10.30.4.9 to 10.0.0.20:443`
      })
    }
    truth.push({ rules: ['R4'], subject: 'api-gateway', note: '420 events in one minute' })
  }
  // R5: Pune, then Frankfurt twelve minutes later
  {
    add(at(9, 11, 0, 0), {
      user: 'vikram.singh',
      ip: people[2].home,
      service: 'vpn-gateway',
      type: 'LOGIN_SUCCESS',
      location: 'Pune, IN',
      message: 'Accepted password for vikram.singh'
    })
    add(at(9, 11, 12, 0), {
      // arrives through his own VPN address, whose exit node geolocates to Frankfurt
      user: 'vikram.singh',
      ip: people[2].vpn,
      service: 'vpn-gateway',
      type: 'LOGIN_SUCCESS',
      location: 'Frankfurt, DE',
      message: `Accepted password for vikram.singh from ${people[2].vpn}`
    })
    truth.push({ rules: ['R5'], subject: 'vikram.singh', note: 'Pune to Frankfurt in 12 min' })
  }
  // R6: one account from four addresses in twenty minutes (same city, so R5 stays quiet)
  {
    ;['10.20.4.200', '10.20.4.201', '172.16.8.4', '192.168.50.17'].forEach((ip, i) => {
      add(at(10, 15, 30 + i * 6, 0), {
        user: 'neha.kapoor',
        ip,
        service: 'sshd',
        type: 'LOGIN_SUCCESS',
        location: 'Pune, IN',
        message: `Accepted password for neha.kapoor from ${ip}`
      })
    })
    truth.push({ rules: ['R6'], subject: 'neha.kapoor', note: '4 IPs in 18 min' })
  }
  // R7: a contractor reads the password store
  {
    ;['/etc/shadow', 'C:\\Secrets\\payroll.xlsx', '/etc/passwd'].forEach((filePath, i) => {
      add(at(11, 22, 15 + i * 2, 0), {
        user: 'temp.contractor',
        ip: '10.20.90.31',
        service: 'fileserver',
        type: 'FILE_ACCESS',
        filePath,
        location: 'Indore, IN',
        message: `temp.contractor opened ${filePath}`
      })
    })
    truth.push({ rules: ['R7'], subject: 'temp.contractor', note: '3 restricted files' })
  }
  // R8: crash and unplanned restart
  {
    add(at(12, 4, 31, 0), {
      ip: '10.0.0.12',
      service: 'systemd',
      type: 'SHUTDOWN',
      message: 'Unexpected shutdown: power loss detected on srv-db-01'
    })
    add(at(12, 4, 36, 0), {
      ip: '10.0.0.12',
      service: 'systemd',
      type: 'RESTART',
      message: 'System restarted after unexpected shutdown on srv-db-01'
    })
    truth.push({
      rules: ['R8'],
      subject: 'systemd',
      note: 'shutdown with no planned record, restart 5 min later'
    })
  }

  // ---- planned maintenance (must NOT raise R8) -----------------------------
  for (const day of [6, 13]) {
    if (day >= days) continue
    const t0 = at(day, 2, 0, 0)
    add(t0, {
      ip: '10.0.0.5',
      service: 'systemd',
      type: 'SHUTDOWN_GRACEFUL',
      message: 'Planned shutdown for maintenance on srv-app-01'
    })
    add(t0 + 30000, {
      ip: '10.0.0.5',
      service: 'systemd',
      type: 'SHUTDOWN',
      message: 'System is going down for maintenance on srv-app-01'
    })
    add(t0 + 240000, {
      ip: '10.0.0.5',
      service: 'systemd',
      type: 'RESTART',
      message: 'System started after maintenance on srv-app-01'
    })
  }

  // ---- normal traffic ------------------------------------------------------
  const normalCount = Math.max(0, rows - out.length)
  const dayWeights = Array.from({ length: days }, (_, d) => {
    const dow = (d + 0) % 7 // day 0 is Monday
    return dow >= 5 ? 0.1 : 1
  })
  const dayTotal = dayWeights.reduce((a, b) => a + b, 0)
  const pickDay = () => {
    let r = rand() * dayTotal
    for (let d = 0; d < days; d++) {
      r -= dayWeights[d]
      if (r <= 0) return d
    }
    return days - 1
  }

  for (let i = 0; i < normalCount; i++) {
    const p = pick(people)
    const day = pickDay()
    const hour = rand() < 0.04 ? rand() * 24 : 8 + (rand() + rand()) * 5
    const t = START + day * DAY + Math.floor(hour * 3600000)
    const useVpn = rand() < 0.2
    const ip = useVpn ? p.vpn : p.home
    const r = rand()
    if (r < 0.14) {
      add(t, {
        user: p.user,
        ip,
        service: useVpn ? 'vpn-gateway' : 'sshd',
        type: 'LOGIN_SUCCESS',
        location: p.city,
        message: `Accepted password for ${p.user} from ${ip}`
      })
    } else if (r < 0.17) {
      add(t, {
        user: p.user,
        ip,
        service: 'sshd',
        type: 'LOGIN_FAILED',
        location: p.city,
        message: `Failed password for ${p.user} from ${ip}`
      })
    } else if (r < 0.5) {
      const filePath = pick(SHARES)
      add(t, {
        user: p.user,
        ip,
        service: 'fileserver',
        type: 'FILE_ACCESS',
        filePath,
        location: p.city,
        message: `${p.user} opened ${filePath}`
      })
    } else {
      const port = pick(NORMAL_PORTS)
      add(t, {
        user: p.user,
        ip,
        service: 'firewall',
        type: 'CONNECTION',
        port,
        location: p.city,
        message: `Connection from ${ip} to 10.0.0.${1 + Math.floor(rand() * 40)}:${port} allowed`
      })
    }
  }

  out.sort((a, b) => a.t - b.t)
  return { rows: out, truth, days, start: START }
}

const fmtTime = (t) => new Date(t).toISOString().slice(0, 19).replace('T', ' ')

function field(v) {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows, header = HEADER) {
  const lines = [header.join(',')]
  for (const r of rows) {
    const byHeader = {
      Timestamp: fmtTime(r.t),
      User: r.user,
      ClientIP: r.ip,
      Service: r.service,
      Message: r.message,
      EventType: r.type,
      DestinationPort: r.port,
      FilePath: r.filePath,
      Location: r.location
    }
    lines.push(header.map((h) => field(byHeader[h])).join(','))
  }
  return lines.join('\n') + '\n'
}

/** Small broken files used by the parser tests. */
export function makeFixtures(rows) {
  const sample = rows.slice(0, 40)
  const good = toCsv(sample)
  const lines = good.trimEnd().split('\n')
  return {
    'empty.csv': '',
    'header-only.csv': lines[0] + '\n',
    'missing-columns.csv': toCsv(
      sample,
      HEADER.filter((h) => h !== 'User')
    ),
    'bad-values.csv':
      lines[0] +
      '\n' +
      [
        'not-a-date,bob,10.0.0.1,sshd,hello,LOGIN_FAILED,,,',
        '2026-03-02 09:00:00,bob,10.0.0.1,sshd,hello,,,,',
        '2026-13-45 99:99:99,bob,10.0.0.1,sshd,hello,LOGIN_FAILED,,,'
      ].join('\n') +
      '\n',
    'mixed.csv':
      [
        lines[0],
        ...lines.slice(1, 11),
        'garbage',
        '2026-02-31 10:00:00,x,10.0.0.1,s,m,LOGIN_FAILED,,,',
        ...lines.slice(11, 21),
        '2026-03-03 10:00:00,x,10.0.0.1,s,m,CONNECTION,99999,,'
      ].join('\n') + '\n',
    'corrupt.csv':
      lines[0] +
      '\n' +
      '2026-03-02 09:00:00,"unterminated,10.0.0.1,sshd\n\u0000\u0001\u0002 binary junk \ufffd\ufffd\n',
    'insufficient.csv': toCsv(sample.map((r) => ({ ...r, location: '', port: '' })))
  }
}
