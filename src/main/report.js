import { RULE_BY_ID } from '../shared/ruleMeta.js'

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )

const fmt = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'

// Chakra UI default palette (red/orange/yellow/gray, 600 shade)
const SEV_COLOR = { critical: '#dc2626', high: '#ea580c', medium: '#ca8a04', low: '#52525b' }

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
  body{font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#18181b;background:#fff;margin:0;padding:48px 56px;max-width:920px}
  h1{font-size:30px;font-weight:600;margin:4px 0}
  h3{font-size:18px;font-weight:600;margin:8px 0 4px}
  .meta,.when,.rule,.status,.more{font-size:12px;color:#71717a}
  .figures{display:flex;gap:16px;margin:24px 0 8px}
  .fig{flex:1;padding:14px 16px;border:1px solid #e4e4e7;border-radius:8px}
  .fig span{font-size:12px;color:#71717a}
  .fig b{display:block;font-size:26px;font-weight:600;margin-top:2px}
  .alert{margin-top:20px;padding:18px 20px;border:1px solid #e4e4e7;border-radius:8px;break-inside:avoid}
  .head{display:flex;gap:10px;align-items:center}
  .sev{font-size:12px;font-weight:600;text-transform:capitalize}
  .status{margin-left:auto;padding:1px 8px;border:1px solid #e4e4e7;border-radius:4px;text-transform:capitalize}
  blockquote{margin:12px 0;padding:10px 14px;border-left:3px solid #2563eb;background:#eff6ff;border-radius:0 6px 6px 0}
  .note{background:#fefce8;padding:8px 12px;border-radius:6px}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}
  th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e4e4e7}
  th{color:#71717a;font-weight:500;background:#fafafa}
  footer{margin-top:40px;font-size:12px;color:#71717a}
  @media print{body{padding:0}}
  </style></head><body>
  <div class="meta">LogGuard &middot; Incident report</div>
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
