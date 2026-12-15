// Events by weekday and hour. One hue from faint to full, so darker means more.
import { useState } from 'react'
import { motion } from 'motion/react'
import { fmtNum, plural } from '../lib/format.js'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first
const HOURS = Array.from({ length: 24 }, (_, h) => h)
const two = (n) => String(n).padStart(2, '0')

export function Heatmap({ cells, measure }) {
  const [hover, setHover] = useState(null)
  const value = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c[measure]]))
  const max = Math.max(1, ...value.values())
  const noun = measure === 'failed' ? 'failed login' : 'event'

  return (
    <div className="heat">
      {ORDER.map((d, row) => (
        <div key={d} className="heat-row">
          <span className="heat-label">{DAYS[d]}</span>
          {HOURS.map((h) => {
            const n = value.get(`${d}-${h}`) || 0
            // square root keeps quiet hours visible beside a large spike
            const share = n ? 0.14 + 0.86 * Math.sqrt(n / max) : 0
            const text = `${DAYS[d]} ${two(h)}:00, ${n ? fmtNum(n) : 'no'} ${n === 1 ? noun : `${noun}s`}`
            return (
              <motion.span
                key={h}
                className="heat-cell"
                style={{ '--share': `${Math.round(share * 100)}%` }}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25, delay: (h + row) * 0.012 }}
                onMouseEnter={() => setHover(text)}
                onMouseLeave={() => setHover(null)}
                title={text}
              />
            )
          })}
        </div>
      ))}
      <div className="heat-row heat-hours">
        <span className="heat-label" />
        {HOURS.map((h) => (
          <span key={h}>{h % 3 === 0 ? two(h) : ''}</span>
        ))}
      </div>
      <div className="row spread small muted">
        <span>{hover || `Busiest hour: ${plural(max, noun)}`}</span>
        <span className="heat-scale">
          Fewer
          {[0, 30, 55, 78, 100].map((s) => (
            <span key={s} className="heat-cell" style={{ '--share': `${s}%` }} />
          ))}
          More
        </span>
      </div>
    </div>
  )
}
