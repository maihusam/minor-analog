import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, groupBy, hhmmss, makeAlert, MIN, minutesBetween } from './helpers.js'

export const meta = RULE_BY_ID.R2

// R2: a successful login that follows at least N failures for the same user
// inside the window, with no other success in between.
export function run(events, cfg) {
  const { failures, windowMin } = cfg.R2
  const windowMs = windowMin * MIN
  const logins = events.filter(
    (e) => (e.type === 'LOGIN_FAILED' || e.type === 'LOGIN_SUCCESS') && e.user
  )
  const alerts = []

  for (const [user, list] of groupBy(logins, (e) => e.user)) {
    list.sort(byT)
    let run = []
    for (const e of list) {
      if (e.type === 'LOGIN_FAILED') {
        run.push(e)
        continue
      }
      const recent = run.filter((f) => e.t - f.t <= windowMs)
      if (recent.length >= failures) {
        const where = [e.ip, e.location].filter(Boolean).join(', ')
        alerts.push(
          makeAlert({
            ruleId: meta.id,
            severity: meta.severity,
            title: `${user} logged in after ${recent.length} failures`,
            summary: `${recent.length} failed logins for ${user} were followed by a successful login at ${hhmmss(
              e.t
            )} UTC, ${minutesBetween(recent[0].t, e.t)} after the first failure${
              where ? ` (success from ${where})` : ''
            }.`,
            subject: user,
            events: [...recent, e]
          })
        )
      }
      run = []
    }
  }
  return alerts
}
