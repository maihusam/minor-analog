// Shared by the main process (rules) and the renderer (labels, checklists).
// Column keys: timestamp, user, ip, service, message, type, port, filePath, location

export const RULE_META = [
  {
    id: 'R1',
    name: 'Repeated failed logins',
    short: 'Failed logins',
    severity: 'high',
    needs: ['timestamp', 'user', 'type'],
    why: 'Many failed sign-ins on one account in a short span usually mean password guessing or a broken script. If nothing blocks the attempts, one lucky guess is enough.',
    verify: [
      'Check whether the account is locked or has lockout enabled',
      'Look at the source IPs: internal, VPN, or external?',
      'Ask the account owner whether they were signing in',
      'Check for a successful login from the same source afterwards'
    ]
  },
  {
    id: 'R2',
    name: 'Login succeeded after failures',
    short: 'Success after failures',
    severity: 'critical',
    needs: ['timestamp', 'user', 'type'],
    why: 'A successful sign-in right after a run of failures can mean the guesses finally worked. It is the strongest sign of a possibly compromised account that this tool looks for.',
    verify: [
      'Confirm with the user that the successful login was theirs',
      'Check what the account did after logging in',
      'Reset the credentials if the source IP is unknown',
      'Review other logins from the same IP'
    ]
  },
  {
    id: 'R3',
    name: 'Port scan',
    short: 'Port scan',
    severity: 'high',
    needs: ['timestamp', 'ip', 'port'],
    why: 'One address probing FTP, SSH, SMTP and RDP ports in quick succession is how attackers map which services a machine exposes before choosing a way in.',
    verify: [
      'Find out whether the source IP is an authorised scanner',
      'Check firewall logs for connections from it that were allowed',
      'Block or rate-limit the address',
      'Check the probed services for weak credentials'
    ]
  },
  {
    id: 'R4',
    name: 'Log volume spike',
    short: 'Volume spike',
    severity: 'medium',
    needs: ['timestamp'],
    why: 'A sudden surge of events can be a flood, a scripted attack, or a misbehaving service. It can also bury other activity in noise.',
    verify: [
      'Find which service or address produced most of the burst',
      'Check whether a deployment or batch job ran at that time',
      'Look at activity just before and after the spike',
      'Check disk and CPU on the affected host'
    ]
  },
  {
    id: 'R5',
    name: 'Location change',
    short: 'Location change',
    severity: 'high',
    needs: ['timestamp', 'user', 'type', 'location'],
    why: 'The same account signing in from two distant places within minutes is physically unlikely, which points to shared or stolen credentials.',
    verify: [
      'Confirm whether the user travels or uses a VPN',
      'Compare the two source IPs',
      'Reset the password and revoke sessions if it is unexplained',
      'Review what happened in the second session'
    ]
  },
  {
    id: 'R6',
    name: 'Many IPs, one account',
    short: 'Multiple IPs',
    severity: 'medium',
    needs: ['timestamp', 'user', 'ip', 'type'],
    why: 'One account appearing from several addresses in a short time can mean the credentials are shared or in use by more than one party.',
    verify: [
      'Check whether the IPs belong to the user (office, VPN, mobile)',
      'Look for logins at the same moment from different IPs',
      'Check whether it is a shared or service account',
      'Rotate the credentials if it is unexplained'
    ]
  },
  {
    id: 'R7',
    name: 'Restricted file access',
    short: 'Restricted files',
    severity: 'critical',
    needs: ['timestamp', 'filePath', 'type'],
    why: 'Reading files such as password stores or secrets folders is rarely part of normal work, and often follows a compromise or insider misuse.',
    verify: [
      "Check whether the user's role needs this file",
      'Review what else the account touched in this period',
      'Look for copies, uploads or archives afterwards',
      'Escalate to the data owner'
    ]
  },
  {
    id: 'R8',
    name: 'Unexpected shutdown or restart',
    short: 'Abnormal restart',
    severity: 'medium',
    needs: ['timestamp', 'type'],
    why: 'A shutdown with no planned-shutdown record may be a crash, power loss, or tampering. A matching restart shows that the system came back.',
    verify: [
      'Check hardware, power and kernel logs for a cause',
      'Check whether maintenance was scheduled',
      'See who was logged in just before it happened',
      'Verify that security services started again after the reboot'
    ]
  }
]

export const RULE_BY_ID = Object.fromEntries(RULE_META.map((r) => [r.id, r]))

export const COLUMN_LABEL = {
  timestamp: 'Timestamp',
  user: 'User',
  ip: 'ClientIP',
  service: 'Service',
  message: 'Message',
  type: 'EventType',
  port: 'DestinationPort',
  filePath: 'FilePath',
  location: 'Location'
}

export const SEVERITIES = ['critical', 'high', 'medium', 'low']
export const STATUSES = ['new', 'investigating', 'resolved']
