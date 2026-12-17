// A case being made, over the whole window. Every line and figure shown comes from the
// file that is being added.
import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { useApp } from '../state/AppState.jsx'
import { LogScan } from '../stage/LogScan.js'
import StatusMark from '../reactbits/StatusMark/StatusMark.jsx'
import { EASE } from '../lib/ease.js'
import { fmtNum, plural, SEV } from '../lib/format.js'

const IMPORT_STAGES = [
  { key: 'reading', label: 'Reading the file' },
  { key: 'parsing', label: 'Checking every row' },
  { key: 'detecting', label: 'Running the eight rules' },
  { key: 'saving', label: 'Saving the case' }
]

/** Which step an import is at. Past the last one means everything is done. */
function stageIndex(stage) {
  const i = IMPORT_STAGES.findIndex((s) => s.key === stage)
  return i < 0 ? IMPORT_STAGES.length : i
}

const list = (words) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`

function wording(at, { filename, rowCount, rejectedCount, found }) {
  if (at < 2) return [IMPORT_STAGES[at].label, filename]
  if (at === 2)
    return [
      'Running eight rules',
      `${plural(rowCount, 'row')} read, ${rejectedCount ? fmtNum(rejectedCount) : 'none'} rejected`
    ]
  const { alerts, bySeverity, skipped } = found
  // a rule that could not run must never read as "nothing there"
  const missed = skipped ? `, ${plural(skipped, 'rule')} skipped` : ''
  const levels = Object.keys(SEV).filter((id) => bySeverity[id])
  const mix = list(levels.map((id) => `${fmtNum(bySeverity[id])} ${SEV[id].label.toLowerCase()}`))
  return [
    alerts ? `${plural(alerts, 'alert')} found` : 'No alerts found',
    `${mix ? `${mix} in ` : ''}${plural(rowCount, 'row')}${missed}`
  ]
}

export function CaseScan() {
  const { run, imports } = useApp()
  const still = useReducedMotion()
  const box = useRef(null)
  const canvas = useRef(null)
  const sheet = useRef(null)
  const scene = useRef(null)
  const welcomed = useRef(!imports?.length) // the welcome sphere was on screen just before
  const at = stageIndex(run.stage)

  useEffect(() => {
    scene.current = new LogScan(box.current, canvas.current, sheet.current, {
      still,
      welcomed: welcomed.current
    })
    return () => scene.current.dispose()
  }, [still])

  useEffect(() => {
    scene.current.setLines(run.sample)
    scene.current.setFound(run.found)
    scene.current.setStep(at)
  }, [still, at, run.sample, run.found])

  const [title, text] = wording(at, run)
  return (
    <section className="case-scan" ref={box} data-step={at}>
      <div className="scan-wall" aria-hidden="true">
        <div className="scan-sheet" ref={sheet} />
      </div>
      <div className="scan-veil" aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
      <div className="scan-say" aria-live="polite">
        <motion.h1
          key={title}
          initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.5, ease: EASE }}
        >
          {title}
        </motion.h1>
        <p className="muted">{text}</p>
      </div>
      <div className="scan-steps">
        {IMPORT_STAGES.map((s, i) => (
          <StatusMark
            key={s.key}
            status={i < at ? 'done' : i === at ? 'running' : 'pending'}
            label={s.label}
            strike={false}
            color="var(--fg)"
            doneColor="var(--fg)"
          />
        ))}
      </div>
    </section>
  )
}
