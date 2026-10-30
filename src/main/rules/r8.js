import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, hhmmss, makeAlert, MIN, minutesBetween } from './helpers.js'

export const meta = RULE_BY_ID.R8

const SYSTEM_TYPES = new Set(['SHUTDOWN', 'SHUTDOWN_GRACEFUL', 'RESTART'])
const BAD_WORDS = /unexpected|crash|power\s*loss|kernel panic|bugcheck|forced|unclean/i

// R8: a shutdown with no planned-shutdown record just before it (or one whose
// message reads like a crash). A restart right after a flagged shutdown joins
// its alert; a lone restart is only flagged when its message reads like a crash.
export function run(events, cfg) {
  const { gracefulWithinMin, restartGraceMin, pairWithinMin } = cfg.R8
  const sys = events.filter((e) => SYSTEM_TYPES.has(e.type)).sort(byT)
  const alerts = []

  let lastGraceful = -Infinity
  let open = null // flagged shutdown waiting for its restart

  const emit = (evs) => {
    const sd = evs.find((e) => e.type === 'SHUTDOWN')
    const rs = evs.find((e) => e.type === 'RESTART')
    const what = sd ? 'shutdown' : 'restart'
    const reason = (sd || rs).message
    alerts.push(
      makeAlert({
        ruleId: meta.id,
        severity: meta.severity,
        title: sd && rs ? 'Unexpected shutdown and restart' : `Unexpected ${what}`,
        summary: `${sd ? 'Shutdown' : 'Restart'} at ${hhmmss((sd || rs).t)} UTC with no planned-shutdown record${
          sd && rs ? `, system restarted ${minutesBetween(sd.t, rs.t)} later` : ''
        }.${reason ? ` Log message: "${reason}"` : ''}`,
        subject: (sd || rs).service || 'system',
        events: evs
      })
    )
  }

  for (const e of sys) {
    if (e.type === 'SHUTDOWN_GRACEFUL') {
      lastGraceful = e.t
      continue
    }
    if (e.type === 'SHUTDOWN') {
      if (open) {
        emit(open)
        open = null
      }
      const planned = e.t - lastGraceful <= gracefulWithinMin * MIN
      const suspicious = BAD_WORDS.test(e.message || '')
      if (!planned || suspicious) open = [e]
      continue
    }
    // RESTART
    if (open && e.t - open[0].t <= pairWithinMin * MIN) {
      open.push(e)
      emit(open)
      open = null
      continue
    }
    if (open) {
      emit(open)
      open = null
    }
    const afterPlanned = e.t - lastGraceful <= restartGraceMin * MIN
    if (!afterPlanned && BAD_WORDS.test(e.message || '')) emit([e])
  }
  if (open) emit(open)
  return alerts
}
