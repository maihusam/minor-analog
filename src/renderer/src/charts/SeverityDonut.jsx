// Alerts by severity. Every slice is also named and counted beside it, so
// nothing depends on colour alone. A slice or its row opens those alerts.
import { useState } from 'react'
import { motion } from 'motion/react'
import { EASE } from '../lib/ease.js'
import { SEV } from '../lib/format.js'

const R = 62
const LENGTH = 2 * Math.PI * R
const GAP = 3

export function SeverityDonut({ counts, total, onPick }) {
  const [hover, setHover] = useState(null)
  const levels = Object.keys(SEV).map((id) => ({ id, label: SEV[id].label, n: counts[id] || 0 }))
  const shown = levels.filter((l) => l.n)
  let start = 0
  const arcs = shown.map((l) => {
    const size = (l.n / total) * LENGTH
    const arc = { ...l, start, size: Math.max(1, size - (shown.length > 1 ? GAP : 0)) }
    start += size
    return arc
  })
  const focus = levels.find((l) => l.id === hover)

  return (
    <div className="donut">
      <div className="donut-ring">
        <svg viewBox="0 0 160 160" role="img" aria-label={`${total} alerts by severity`}>
          {arcs.map((a, i) => (
            <motion.circle
              key={a.id}
              className={`donut-arc tone-${a.id}`}
              data-dim={hover && hover !== a.id ? '' : undefined}
              cx="80"
              cy="80"
              r={R}
              strokeDashoffset={-a.start}
              initial={{ strokeDasharray: `0 ${LENGTH}` }}
              animate={{ strokeDasharray: `${a.size} ${LENGTH - a.size}` }}
              transition={{ duration: 0.7, delay: 0.15 + i * 0.12, ease: EASE }}
              onMouseEnter={() => setHover(a.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onPick(a.id)}
            />
          ))}
        </svg>
        <div className="donut-centre">
          <span className="donut-number">{focus ? focus.n : total}</span>
          <span className="tiny muted">{focus ? focus.label : 'alerts'}</span>
        </div>
      </div>
      <div className="donut-legend">
        {levels.map((l) => (
          <button
            type="button"
            key={l.id}
            className={`legend-row tone-${l.id}`}
            disabled={!l.n}
            onMouseEnter={() => setHover(l.id)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onPick(l.id)}
          >
            <span className="legend-dot" />
            <span className="grow">{l.label}</span>
            <span className="strong">{l.n}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
