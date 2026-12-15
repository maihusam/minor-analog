// Every file analysed on this computer. Open one, search them, or delete one.
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText, FileUp, Trash2 } from 'lucide-react'
import { RiSearchLine } from '@remixicon/react'
import { AnimatePresence, motion } from 'motion/react'
import { Input } from '@/components/base/input/input'
import { useApp } from '../state/AppState.jsx'
import { PageHeader } from '../components/common.jsx'
import { Badge, Button, Dialog, Hint, Segment } from '../components/ui.jsx'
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

function CaseCard({ item, open, order, onOpen, onDelete }) {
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
          {item.rejectedCount > 0 && ` (${fmtNum(item.rejectedCount)} rejected)`}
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
  const { imports, activeId, setActive, removeImport, startImport } = useApp()
  const nav = useNavigate()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [target, setTarget] = useState(null) // the case awaiting delete confirmation
  const cancel = useCallback(() => setTarget(null), [])

  if (imports === null) return null
  if (!imports.length) return <EmptyHome />

  const q = search.trim().toLowerCase()
  const shown = imports.filter((i) => i.filename.toLowerCase().includes(q)).sort(ORDER[sort])

  return (
    <div className="page">
      <PageHeader title="Cases" description={`${plural(imports.length, 'case')} on this computer`}>
        <Button variant="primary" onClick={() => startImport('dialog')}>
          <FileUp size={16} />
          Import a file
        </Button>
      </PageHeader>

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

      <div className="case-cards">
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
            />
          ))}
        </AnimatePresence>
      </div>
      {!shown.length && <p className="muted">No case has “{search}” in its name.</p>}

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
