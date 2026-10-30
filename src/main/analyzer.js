import { THRESHOLDS } from './config.js'
import { COLUMN_LABEL } from '../shared/ruleMeta.js'
import * as r1 from './rules/r1.js'
import * as r2 from './rules/r2.js'
import * as r3 from './rules/r3.js'
import * as r4 from './rules/r4.js'
import * as r5 from './rules/r5.js'
import * as r6 from './rules/r6.js'
import * as r7 from './rules/r7.js'
import * as r8 from './rules/r8.js'

export const RULES = [r1, r2, r3, r4, r5, r6, r7, r8]

const MIN = 60000

/**
 * Runs every rule. A rule whose columns are missing or empty in this file is
 * skipped and reported, never treated as "all clear".
 */
export function analyze(events, nonEmpty, thresholds = THRESHOLDS) {
  const alerts = []
  const skipped = []
  const ran = []

  for (const rule of RULES) {
    const absent = rule.meta.needs.filter((k) => !nonEmpty.has(k))
    if (absent.length) {
      skipped.push({
        rule: rule.meta.id,
        reason: `${absent.map((k) => COLUMN_LABEL[k]).join(', ')} missing or empty`
      })
      continue
    }
    try {
      alerts.push(...rule.run(events, thresholds))
      ran.push(rule.meta.id)
    } catch (err) {
      skipped.push({ rule: rule.meta.id, reason: `rule error: ${err.message}` })
    }
  }

  alerts.sort((a, b) => a.firstT - b.firstT || a.ruleId.localeCompare(b.ruleId))
  correlate(alerts, thresholds.correlationGapMin * MIN)
  return { alerts, skipped, ran }
}

/**
 * Event correlation: alerts that share evidence events, or hit the same
 * subject close together in time, are one incident. Numbered from 1 in time
 * order; an alert on its own gets incident = null.
 */
export function correlate(alerts, gapMs) {
  const parent = alerts.map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const union = (a, b) => {
    parent[find(a)] = find(b)
  }

  const byEvent = new Map()
  const bySubject = new Map()
  alerts.forEach((a, i) => {
    for (const id of a.eventIds) {
      if (byEvent.has(id)) union(i, byEvent.get(id))
      else byEvent.set(id, i)
    }
    if (a.subject) {
      const list = bySubject.get(a.subject) || []
      bySubject.set(a.subject, list)
      list.push(i)
    }
  })
  for (const list of bySubject.values()) {
    list.sort((x, y) => alerts[x].firstT - alerts[y].firstT)
    let reach = -Infinity
    let prev = -1
    for (const i of list) {
      if (prev >= 0 && alerts[i].firstT - reach <= gapMs) union(i, prev)
      reach = Math.max(reach, alerts[i].lastT)
      prev = i
    }
  }

  const groups = new Map()
  alerts.forEach((_, i) => {
    const root = find(i)
    const g = groups.get(root) || []
    groups.set(root, g)
    g.push(i)
  })
  let n = 0
  for (const members of [...groups.values()].sort((a, b) => a[0] - b[0])) {
    if (members.length < 2) {
      alerts[members[0]].incident = null
      continue
    }
    n++
    for (const i of members) alerts[i].incident = n
  }
  return alerts
}
