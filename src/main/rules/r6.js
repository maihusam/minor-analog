import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, distinct, findBursts, groupBy, makeAlert, MIN, minutesBetween } from './helpers.js'

export const meta = RULE_BY_ID.R6

// R6: one user seen from at least N different IPs inside a window.
export function run(events, cfg) {
  const { distinctIps, windowMin } = cfg.R6
  const logins = events.filter(
    (e) => (e.type === 'LOGIN_SUCCESS' || e.type === 'LOGIN_FAILED') && e.user && e.ip
  )
  const alerts = []

  for (const [user, list] of groupBy(logins, (e) => e.user)) {
    list.sort(byT)
    for (const burst of findBursts(list, windowMin * MIN, distinctIps, (e) => e.ip)) {
      const ips = distinct(burst, 'ip')
      alerts.push(
        makeAlert({
          ruleId: meta.id,
          severity: meta.severity,
          title: `${user} used ${ips.length} different IPs`,
          summary: `${user} logged in from ${ips.length} different IPs (${ips.join(
            ', '
          )}) within ${minutesBetween(burst[0].t, burst[burst.length - 1].t)}.`,
          subject: user,
          events: burst
        })
      )
    }
  }
  return alerts
}
