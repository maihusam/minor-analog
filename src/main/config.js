// Everything tunable lives here: thresholds, column aliases, defaults.

export const DEFAULT_SETTINGS = {
  model: 'qwen2.5:0.5b'
}

export const OLLAMA_URL = 'http://127.0.0.1:11434'
export const LLM_TIMEOUT_MS = 60000
export const MAX_EVIDENCE = 50
export const MAX_REJECTED_STORED = 5000

// A user or file needs this many other events before an alert is compared with them
export const MIN_USUAL_EVENTS = 20

// Each step of adding a case stays on screen at least this long, so the animation can be
// followed on small files. Steps that take longer by themselves are not delayed.
export const STAGE_MS = { reading: 1600, parsing: 2400, detecting: 2600, saving: 1600, done: 2000 }

// Windows are in minutes. R4/R7/R8 have their own meaning, see docs/03_RULES_SPEC.md
export const THRESHOLDS = {
  R1: { failures: 5, windowMin: 5 },
  R2: { failures: 3, windowMin: 10 },
  R3: { distinctPorts: 3, windowMin: 2, ports: [21, 22, 25, 3389] },
  R4: { multiplier: 5, minBaseline: 5 },
  R5: { windowMin: 30 },
  R6: { distinctIps: 3, windowMin: 60 },
  R7: {
    clusterGapMin: 60,
    restricted: [
      '/etc/shadow',
      '/etc/passwd',
      '/etc/sudoers',
      '/root/.ssh',
      'c:/secrets',
      'c:/windows/system32/config',
      'ntds.dit'
    ]
  },
  R8: { gracefulWithinMin: 5, restartGraceMin: 30, pairWithinMin: 30 },
  correlationGapMin: 30
}

// Header aliases per canonical column. Compared after lower-casing and
// stripping everything except letters and digits.
export const COLUMN_ALIASES = {
  timestamp: ['timestamp', 'time', 'datetime', 'date', 'eventtime', 'loggedat'],
  user: ['user', 'username', 'account', 'userid', 'accountname'],
  ip: ['clientip', 'ip', 'ipaddress', 'sourceip', 'srcip', 'remoteip', 'source'],
  service: ['service', 'process', 'app', 'application', 'program'],
  message: ['message', 'msg', 'description', 'details'],
  type: ['eventtype', 'event', 'type', 'action', 'category'],
  port: ['destinationport', 'destport', 'dstport', 'port'],
  filePath: ['filepath', 'file', 'path', 'objectname'],
  location: ['location', 'geo', 'geolocation', 'country', 'city']
}

// Columns an import cannot work without. Everything else is optional,
// and rules that depend on a missing optional column are skipped.
export const REQUIRED_COLUMNS = ['timestamp', 'user', 'ip', 'type']

// Raw EventType values (upper-cased, non-alphanumerics -> "_") mapped to the
// names the rules use. Unknown values are kept as they are.
export const EVENT_TYPE_ALIASES = {
  LOGIN_FAILED: [
    'LOGIN_FAILED',
    'FAILED_LOGIN',
    'LOGIN_FAILURE',
    'LOGON_FAILURE',
    'AUTH_FAILURE',
    'AUTH_FAILED',
    'AUTHENTICATION_FAILED',
    'FAILED_PASSWORD'
  ],
  LOGIN_SUCCESS: [
    'LOGIN_SUCCESS',
    'LOGIN_SUCCEEDED',
    'SUCCESSFUL_LOGIN',
    'LOGON_SUCCESS',
    'AUTH_SUCCESS',
    'AUTHENTICATION_SUCCESS',
    'ACCEPTED_PASSWORD'
  ],
  CONNECTION: ['CONNECTION', 'NETWORK_CONNECTION', 'CONNECT', 'PORT_PROBE', 'TCP_CONNECT'],
  FILE_ACCESS: ['FILE_ACCESS', 'FILE_READ', 'FILE_OPEN', 'FILE_WRITE', 'OBJECT_ACCESS'],
  SHUTDOWN: ['SHUTDOWN', 'SYSTEM_SHUTDOWN', 'POWER_OFF', 'HALT'],
  SHUTDOWN_GRACEFUL: ['SHUTDOWN_GRACEFUL', 'GRACEFUL_SHUTDOWN', 'PLANNED_SHUTDOWN'],
  RESTART: ['RESTART', 'SYSTEM_RESTART', 'REBOOT', 'SYSTEM_START', 'BOOT']
}
