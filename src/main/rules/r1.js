import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, distinct, findBursts, groupBy, listUpTo, makeAlert, MIN, span } from './helpers.js'

export const meta = RULE_BY_ID.R1

// R1: at least N failed logins for one user inside a time window.
export function run(events, cfg) {
  const { failures, windowMin } = cfg.R1
  const failed = events.filter((e) => e.type === 'LOGIN_FAILED' && e.user)
  const alerts = []

  for (const [user, list] of groupBy(failed, (e) => e.user)) {
    list.sort(byT)
    for (const burst of findBursts(list, windowMin * MIN, failures)) {
      const ips = distinct(burst, 'ip')
      alerts.push(
        makeAlert({
          ruleId: meta.id,
          severity: meta.severity,
          title: `${burst.length} failed logins for ${user}`,
          summary: `${burst.length} failed logins for ${user} between ${span(burst)}${
            ips.length ? `, from ${listUpTo(ips)}` : ''
          }.`,
          subject: user,
          events: burst
        })
      )
    }
  }
  return alerts
}
