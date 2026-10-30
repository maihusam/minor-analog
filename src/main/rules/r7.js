import { RULE_BY_ID } from '../../shared/ruleMeta.js'
import { byT, groupBy, listUpTo, makeAlert, MIN, plural, span } from './helpers.js'

export const meta = RULE_BY_ID.R7

const norm = (p) => p.replace(/\\/g, '/').toLowerCase()

// R7: file access to a restricted path. Hits by one user close together in
// time are reported as a single alert.
export function run(events, cfg) {
  const restricted = cfg.R7.restricted.map(norm)
  const gapMs = cfg.R7.clusterGapMin * MIN
  const hits = events.filter(
    (e) =>
      e.type === 'FILE_ACCESS' && e.filePath && restricted.some((r) => norm(e.filePath).includes(r))
  )
  const alerts = []

  for (const [user, list] of groupBy(hits, (e) => e.user || 'unknown user')) {
    list.sort(byT)
    let cluster = []
    const flush = () => {
      if (!cluster.length) return
      const paths = [...new Set(cluster.map((e) => e.filePath))]
      alerts.push(
        makeAlert({
          ruleId: meta.id,
          severity: meta.severity,
          title: `${user} opened restricted files`,
          summary: `${user} made ${plural(cluster.length, 'attempt')} to access ${plural(
            paths.length,
            'restricted file'
          )} (${listUpTo(paths, 3)}) between ${span(cluster)}.`,
          subject: user,
          events: cluster
        })
      )
      cluster = []
    }
    for (const e of list) {
      if (cluster.length && e.t - cluster[cluster.length - 1].t > gapMs) flush()
      cluster.push(e)
    }
    flush()
  }
  return alerts
}
