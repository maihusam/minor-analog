import { RULE_BY_ID } from '../shared/ruleMeta.js'

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )

const fmt = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'

const SEV_COLOR = { critical: '#c62a1b', high: '#b86e00', medium: '#23706a', low: '#51618a' }

/** A single self-contained HTML document, used for both the HTML and PDF export. */
export function buildReportHtml(db, importId) {
  const summary = db.getSummary(importId)
  if (!summary) throw new Error('Import not found.')
  const { rows } = db.listAlerts({ importId, sort: 'severity' })
  const details = rows.map((r) => db.getAlert(r.id))

  const sev = (s) => summary.bySeverity[s] || 0
  const open = rows.filter((r) => r.status !== 'resolved').length

  const alertBlocks = details
    .map(({ alert, events, explanation, related }) => {
      const rule = RULE_BY_ID[alert.ruleId]
      const ev = events
        .map(
          (
            e
          ) => `<tr><td>${esc(e.ts.slice(11, 19))}</td><td>${esc(e.user)}</td><td>${esc(e.ip)}</td>
            <td>${esc(e.type)}</td><td>${esc(e.message || e.filePath || (e.port != null ? 'port ' + e.port : ''))}</td></tr>`
        )
        .join('')
      return `
      <section class="alert">
        <div class="head">
          <span class="sev" style="color:${SEV_COLOR[alert.severity]}">&#9632; ${esc(alert.severity)}</span>
          <span class="rule">${esc(alert.ruleId)} &middot; ${esc(rule?.name)}</span>
          <span class="status">${esc(alert.status)}</span>
        </div>
        <h3>${esc(alert.title)}</h3>
        <p class="when">${esc(fmt(alert.firstT))}${alert.lastT !== alert.firstT ? ' &rarr; ' + esc(fmt(alert.lastT)) : ''}${
          alert.incident ? ` &middot; incident ${alert.incident}` : ''
        }${related.length ? ` (with ${related.map((r) => esc(r.ruleId)).join(', ')})` : ''}</p>
        <p>${esc(alert.summary)}</p>
        ${
          explanation
            ? `<blockquote><b>${explanation.source === 'llm' ? 'AI-generated, advisory' : 'Standard description'}${
                explanation.model ? ' &middot; ' + esc(explanation.model) : ''
              }</b><br>${esc(explanation.text)}</blockquote>`
            : ''
        }
        ${alert.note ? `<p class="note"><b>Analyst note:</b> ${esc(alert.note)}</p>` : ''}
        <table><thead><tr><th>Time</th><th>User</th><th>IP</th><th>Type</th><th>Detail</th></tr></thead><tbody>${ev}</tbody></table>
        ${alert.evidenceTotal > events.length ? `<p class="more">Showing ${events.length} of ${alert.evidenceTotal} events.</p>` : ''}
      </section>`
    })
    .join('')

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>LogGuard report - ${esc(summary.import.filename)}</title>
<style>
  *{box-sizing:border-box}
  body{font:14px/1.55 Georgia,'Times New Roman',serif;color:#1b1915;background:#faf8f2;margin:0;padding:48px 56px;max-width:900px}
  h1{font-size:34px;margin:0 0 4px;letter-spacing:-.01em}
  h3{font-size:18px;margin:6px 0 4px}
  .meta,.when,.rule,.status,.more{font:12px/1.4 Consolas,'Courier New',monospace;color:#5e584b}
  .figures{display:flex;gap:36px;margin:28px 0 8px;padding:14px 0;border-top:1px solid #b9b09a;border-bottom:1px solid #b9b09a}
  .fig b{display:block;font-size:30px;font-weight:400}
  .fig span{font:11px Consolas,monospace;text-transform:uppercase;letter-spacing:.08em;color:#5e584b}
  .alert{margin-top:28px;padding-top:14px;border-top:1px solid #d8d1bf;break-inside:avoid}
  .head{display:flex;gap:14px;align-items:baseline}
  .sev{font:600 12px Consolas,monospace;text-transform:uppercase;letter-spacing:.08em}
  blockquote{margin:10px 0;padding:8px 14px;border-left:3px solid #1b1915;background:#f0ebdd}
  .note{background:#fff6d8;padding:6px 10px}
  table{width:100%;border-collapse:collapse;font:12px Consolas,monospace;margin-top:8px}
  th,td{text-align:left;padding:3px 8px;border-bottom:1px solid #e6e0d0}
  th{color:#5e584b;font-weight:400;text-transform:uppercase;letter-spacing:.06em;font-size:11px}
  footer{margin-top:40px;font:11px Consolas,monospace;color:#8d8672}
  @media print{body{padding:0;background:#fff}}
</style></head><body>
  <div class="meta">LOGGUARD &middot; INCIDENT REPORT</div>
  <h1>${esc(summary.import.filename)}</h1>
  <div class="meta">Imported ${esc(summary.import.importedAt.slice(0, 19).replace('T', ' '))} UTC &middot; ${
    summary.firstT != null ? esc(fmt(summary.firstT)) + ' to ' + esc(fmt(summary.lastT)) : ''
  }</div>
  <div class="figures">
    <div class="fig"><b>${summary.totalEvents.toLocaleString('en-US')}</b><span>events</span></div>
    <div class="fig"><b>${summary.totalAlerts}</b><span>alerts</span></div>
    <div class="fig"><b>${sev('critical')}</b><span>critical</span></div>
    <div class="fig"><b>${sev('high')}</b><span>high</span></div>
    <div class="fig"><b>${open}</b><span>not resolved</span></div>
  </div>
  ${
    summary.skippedRules.length
      ? `<p class="meta">Rules not evaluated: ${summary.skippedRules.map((s) => esc(s.rule + ' (' + s.reason + ')')).join('; ')}</p>`
      : ''
  }
  ${alertBlocks || '<p>No alerts were raised for this file.</p>'}
  <footer>Generated by LogGuard on ${esc(new Date().toISOString().slice(0, 19).replace('T', ' '))} UTC. Detection is rule-based; AI text is advisory only.</footer>
</body></html>`
}
