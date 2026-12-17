// Every file analysed on this computer. Add one, open one, search them, or delete one.
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText, Plus, Trash2 } from 'lucide-react'
import { RiSearchLine } from '@remixicon/react'
import { AnimatePresence, motion } from 'motion/react'
import { Input } from '@/components/base/input/input'
import { RULE_META } from '@shared/ruleMeta.js'
import { useApp } from '../state/AppState.jsx'
import { PageHeader } from '../components/common.jsx'
import { Badge, Button, Dialog, Hint, Segment } from '../components/ui.jsx'
import { FileFormat } from '../components/FileFormat.jsx'
import { RejectedRows } from '../components/RejectedRows.jsx'
import StatusMark from '../reactbits/StatusMark/StatusMark.jsx'
import HoldButton from '../reactbits/HoldButton/HoldButton.jsx'
import { EASE } from '../lib/ease.js'
import { fmtImported, fmtNum, fmtRange, plural, SEV } from '../lib/format.js'
import { EmptyHome } from './Overview.jsx'

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'alerts', label: 'Most alerts' },
  { value: 'name', label: 'Name' }
]

const ORDER = {
  newest: (a, b) => b.id - a.id,
  alerts: (a, b) => b.alertCount - a.alertCount || b.id - a.id,
  name: (a, b) => a.filename.localeCompare(b.filename) || b.id - a.id
}

const STAGES = [
  { key: 'reading', label: 'Reading the file' },
  { key: 'parsing', label: 'Checking every row' },
  { key: 'detecting', label: 'Running the eight rules' },
  { key: 'saving', label: 'Saving the case' }
]

/** The first tile. It adds a case, and shows the progress while one is being made. */
function NewCase() {
  const { run, startImport, canSample } = useApp()

  if (run.phase === 'running') {
    const found = STAGES.findIndex((s) => s.key === run.stage)
    const at = found < 0 ? STAGES.length : found
    return (
      <motion.article
        key="progress"
        className="case-tile"
        data-open
        aria-live="polite"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <div className="case-tile-head">
          <FileText size={18} />
          <h2 className="case-title">{run.filename}</h2>
        </div>
        <div className="stack stack--tight">
          {STAGES.map((s, i) => (
            <StatusMark
              key={s.key}
              status={i < at ? 'done' : i === at ? 'running' : 'pending'}
              label={s.label}
              strike={false}
              color="var(--fg)"
              doneColor="var(--green)"
            />
          ))}
        </div>
        <div className="progress case-progress" aria-hidden="true">
          <span style={{ transform: `scaleX(${(at + 0.5) / (STAGES.length + 0.5)})` }} />
        </div>
      </motion.article>
    )
  }

  return (
    <motion.div key="add" className="add-tile" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <button type="button" className="add-case" onClick={() => startImport('dialog')}>
        <span className="add-plus" aria-hidden="true">
          <Plus size={24} strokeWidth={1.75} />
        </span>
        <span className="add-title">Add a case</span>
        <span className="small muted">or drop a CSV file anywhere</span>
      </button>
      <div className="add-info">
        <FileFormat />
      </div>
      {canSample && (
        <button
          type="button"
          className="entity small add-sample"
          onClick={() => startImport('sample')}
        >
          Use the sample
        </button>
      )}
    </motion.div>
  )
}

/** How many rules ran. Skipped ones are named, with the reason on hover or focus. */
function RulesRun({ skipped }) {
  const total = RULE_META.length
  if (!skipped.length) return `${total} of ${total} ran`
  return (
    <>
      {total - skipped.length} of {total} ran,{' '}
      <Hint text={skipped.map((s) => `${s.rule}: ${s.reason}`).join(' · ')}>
        <span className="entity" tabIndex={0} role="note">
          {skipped.map((s) => s.rule).join(', ')} skipped
        </span>
      </Hint>
    </>
  )
}

function SeverityMix({ item }) {
  const levels = Object.keys(SEV).filter((id) => item.bySeverity[id])
  if (!levels.length) return <p className="small muted">No alerts in this file</p>
  return (
    <div className="stack stack--tight">
      <div className="mix" aria-hidden="true">
        {levels.map((id) => (
          <span key={id} className={`tone-${id}`} style={{ flexGrow: item.bySeverity[id] }} />
        ))}
      </div>
      <div className="row wrap small">
        {levels.map((id) => (
          <span key={id} className={`mix-key tone-${id}`}>
            <span className="legend-dot" />
            {item.bySeverity[id]} {SEV[id].label.toLowerCase()}
          </span>
        ))}
      </div>
    </div>
  )
}

function CaseCard({ item, open, order, onOpen, onDelete, onRejected }) {
  return (
    <motion.article
      layout
      className="case-tile"
      data-open={open || undefined}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ duration: 0.35, delay: Math.min(order, 8) * 0.05, ease: EASE }}
    >
      <div className="case-tile-head">
        <FileText size={18} />
        <h2 className="case-title">{item.filename}</h2>
        {open && <Badge tone="blue">Open now</Badge>}
      </div>

      <dl className="case-facts">
        <dt>Imported</dt>
        <dd>{fmtImported(item.importedAt)}</dd>
        <dt>Log period</dt>
        <dd>{item.firstT == null ? '—' : `${fmtRange(item.firstT, item.lastT)} UTC`}</dd>
        <dt>Rows</dt>
        <dd>
          {fmtNum(item.rowCount)}
          {item.rejectedCount > 0 && (
            <>
              {' '}
              (
              <button type="button" className="entity" onClick={onRejected}>
                {fmtNum(item.rejectedCount)} rejected
              </button>
              )
            </>
          )}
        </dd>
        <dt>Rules</dt>
        <dd>
          <RulesRun skipped={item.skippedRules} />
        </dd>
      </dl>

      <SeverityMix item={item} />

      <div className="case-tile-foot">
        <span className="small muted">
          {item.alertCount > 0 &&
            `${item.resolvedCount} of ${plural(item.alertCount, 'alert')} resolved`}
        </span>
        <Hint text="Delete this case">
          <Button
            size="sm"
            iconOnly
            leadingIcon={Trash2}
            className="text-red-500"
            aria-label={`Delete ${item.filename}`}
            onClick={onDelete}
          />
        </Hint>
        <Button size="sm" variant={open ? 'secondary' : 'primary'} onClick={onOpen}>
          Open
        </Button>
      </div>
    </motion.article>
  )
}

export default function CasesPage() {
  const { imports, activeId, setActive, removeImport, refreshImports, run } = useApp()
  const nav = useNavigate()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [target, setTarget] = useState(null) // the case awaiting delete confirmation
  const [rejected, setRejected] = useState(null) // the case whose rejected rows are shown
  const cancel = useCallback(() => setTarget(null), [])
  const closeRejected = useCallback(() => setRejected(null), [])
  const adding = run.phase === 'running'

  // statuses may have changed on other screens since the list was read
  useEffect(() => {
    refreshImports().catch(() => {})
  }, [refreshImports])

  // a search must not hide the case being added
  useEffect(() => {
    if (adding) setSearch('')
  }, [adding])

  if (imports === null) return null
  if (!imports.length && !adding) return <EmptyHome />

  const q = search.trim().toLowerCase()
  const shown = imports.filter((i) => i.filename.toLowerCase().includes(q)).sort(ORDER[sort])

  return (
    <div className="page">
      <PageHeader
        title="Cases"
        description={
          imports.length
            ? `${plural(imports.length, 'case')} on this computer`
            : 'Adding your first case'
        }
      />

      {imports.length > 0 && (
        <div className="row wrap spread">
          <div className="case-search">
            <Input
              size="small"
              aria-label="Search cases"
              placeholder="Search by file name"
              value={search}
              onChange={setSearch}
              leadingIcon={RiSearchLine}
            />
          </div>
          <Segment label="Sort cases" items={SORTS} value={sort} onChange={setSort} />
        </div>
      )}

      <div className="case-cards">
        <NewCase />
        <AnimatePresence>
          {shown.map((item, i) => (
            <CaseCard
              key={item.id}
              item={item}
              order={i}
              open={item.id === activeId}
              onOpen={() => {
                setActive(item.id)
                nav('/')
              }}
              onDelete={() => setTarget(item)}
              onRejected={() => setRejected(item)}
            />
          ))}
        </AnimatePresence>
      </div>
      {!shown.length && search && <p className="muted">No case has “{search}” in its name.</p>}

      <RejectedRows item={rejected} onClose={closeRejected} />

      <Dialog
        size="sm"
        open={!!target}
        onClose={cancel}
        title="Delete this case?"
        footer={
          <>
            <Button onClick={cancel}>Cancel</Button>
            <HoldButton
              size="sm"
              holdTime={1200}
              backgroundColor="var(--muted)"
              textColor="var(--fg)"
              fillColor="#dc2626"
              fillTextColor="#ffffff"
              onHold={() => {
                removeImport(target.id)
                setTarget(null)
              }}
            >
              Hold to delete
            </HoldButton>
          </>
        }
      >
        <p>
          {target?.filename} and its alerts, notes and explanations will be removed from this
          computer. This cannot be undone.
        </p>
      </Dialog>
    </div>
  )
}
