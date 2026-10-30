import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, findBursts, groupBy, makeAlert, MIN, span } from './helpers.js'

export const meta = RULE_BY_ID.R3

// R3: one source IP touching at least N distinct watched ports in a window.
export function run(events, cfg) {
  const { distinctPorts, windowMin, ports } = cfg.R3
  const watched = new Set(ports)
  const probes = events.filter((e) => e.ip && e.port != null && watched.has(e.port))
  const alerts = []

  for (const [ip, list] of groupBy(probes, (e) => e.ip)) {
    list.sort(byT)
    for (const burst of findBursts(list, windowMin * MIN, distinctPorts, (e) => e.port)) {
      const hitPorts = [...new Set(burst.map((e) => e.port))].sort((a, b) => a - b)
      alerts.push(
        makeAlert({
          ruleId: meta.id,
          severity: meta.severity,
          title: `Port scan from ${ip}`,
          summary: `${ip} probed ${hitPorts.length} watched ports (${hitPorts.join(', ')}) between ${span(
            burst
          )}.`,
          subject: ip,
          events: burst
        })
      )
    }
  }
  return alerts
}
