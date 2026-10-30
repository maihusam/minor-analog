import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, groupBy, makeAlert, MIN, minutesBetween } from './helpers.js'

export const meta = RULE_BY_ID.R5

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

// R5: two consecutive successful logins for a user from different locations,
// closer together in time than anyone could travel.
export function run(events, cfg) {
  const windowMs = cfg.R5.windowMin * MIN
  const logins = events.filter((e) => e.type === 'LOGIN_SUCCESS' && e.user && e.location)
  const alerts = []

  for (const [user, list] of groupBy(logins, (e) => e.user)) {
    list.sort(byT)
    let chain = null
    const flush = () => {
      if (!chain) return
      const places = [...new Set(chain.map((e) => e.location))]
      alerts.push(
        makeAlert({
          ruleId: meta.id,
          severity: meta.severity,
          title: `${user} appeared in ${places.length} places`,
          summary: `${user} signed in from ${places.join(' then ')} within ${minutesBetween(
            chain[0].t,
            chain[chain.length - 1].t
          )}.`,
          subject: user,
          events: chain
        })
      )
      chain = null
    }
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1]
      const b = list[i]
      const jump = !same(a.location, b.location) && b.t - a.t <= windowMs
      if (jump) {
        if (!chain) chain = [a]
        chain.push(b)
      } else {
        flush()
      }
    }
    flush()
  }
  return alerts
}
