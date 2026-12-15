// The users or addresses named by the most alerts. One hue: only length varies.
import { motion } from 'motion/react'
import { EASE } from '../lib/ease.js'
import { plural } from '../lib/format.js'

export function RankBars({ rows, onPick }) {
  if (!rows.length) return <p className="muted">No alert names one.</p>
  const max = rows[0].alerts
  return (
    <div className="rank">
      {rows.map((r, i) => (
        <button
          type="button"
          key={r.value}
          className="rank-row"
          title={`Show every alert involving ${r.value}`}
          onClick={() => onPick(r.value)}
        >
          <span className="rank-name truncate">{r.value}</span>
          <span className="rank-track">
            <motion.span
              className="rank-bar"
              initial={{ width: 0 }}
              animate={{ width: `${(r.alerts / max) * 100}%` }}
              transition={{ duration: 0.6, delay: 0.1 + i * 0.07, ease: EASE }}
            />
          </span>
          <span className="small muted rank-count">{plural(r.alerts, 'alert')}</span>
        </button>
      ))}
    </div>
  )
}
