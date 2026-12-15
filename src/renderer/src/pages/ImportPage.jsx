import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, FileUp, Sparkles, Trash2, TriangleAlert } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { PageHeader } from '../components/common.jsx'
import { Badge, Button, Card, DataTable, Dialog, Hint, Notice } from '../components/ui.jsx'
import CountUp from '../reactbits/CountUp/CountUp.jsx'
import DotGrid from '../reactbits/DotGrid/DotGrid.jsx'
import HoldButton from '../reactbits/HoldButton/HoldButton.jsx'
import StatusMark from '../reactbits/StatusMark/StatusMark.jsx'
import { useColors } from '../theme/useColors.js'
import { fmtImported, fmtNum, fmtSpan, plural } from '../lib/format.js'

const STAGES = [
  { key: 'reading', label: 'Reading the file' },
  { key: 'parsing', label: 'Parsing and validating rows' },
  { key: 'detecting', label: 'Checking the eight rules' },
  { key: 'saving', label: 'Saving to the local database' }
]
const ORDER = ['reading', 'parsing', 'detecting', 'saving', 'done']

const COLUMNS = [
  {
    name: 'Timestamp',
    need: 'required',
    note: 'When it happened, read as UTC if no zone is given'
  },
  { name: 'User', need: 'required', note: 'Account name' },
  { name: 'ClientIP', need: 'required', note: 'Source address' },
  {
    name: 'EventType',
    need: 'required',
    note: 'Login failed / login success, connection, file access, shutdown…'
  },
  { name: 'DestinationPort', need: 'optional', note: 'Unlocks the port scan rule (R3)' },
  { name: 'Location', need: 'optional', note: 'Unlocks the location change rule (R5)' },
  { name: 'FilePath', need: 'optional', note: 'Unlocks the restricted file rule (R7)' },
  { name: 'Service, Message', need: 'optional', note: 'Shown as context in the evidence' }
]

function Tracker() {
  const { run, explain } = useApp()
  const result = run.result
  const at = Math.max(0, ORDER.indexOf(run.stage))
  const dur = {
    parsing: result?.timings.parseMs,
    detecting: result?.timings.detectMs,
    saving: result?.timings.saveMs
  }

  const mark = (state) => ({ done: 'done', active: 'running', pending: 'pending' })[state]

  return (
    <Card>
      <div className="stack">
        {STAGES.map((s, i) => {
          const state = run.phase === 'done' || i < at ? 'done' : i === at ? 'active' : 'pending'
          return (
            <div key={s.key} className="row">
              <span className="grow">
                <StatusMark
                  status={mark(state)}
                  label={s.label}
                  strike={false}
                  color="var(--fg)"
                  doneColor="var(--green)"
                />
              </span>
              <span className="small muted">{dur[s.key] != null ? fmtSpan(dur[s.key]) : ''}</span>
            </div>
          )
        })}
        {run.phase === 'done' && (
          <div className="row">
            <span className="grow">
              <StatusMark
                status={explain ? 'running' : 'done'}
                progress={explain ? explain.done / explain.total : undefined}
                label="Writing explanations"
                strike={false}
                color="var(--fg)"
                doneColor="var(--green)"
              />
            </span>
            <span className="small muted">
              {explain ? `${explain.done} / ${explain.total}` : ''}
            </span>
          </div>
        )}
      </div>
    </Card>
  )
}

function RejectedDialog({ importId, count, open, onClose }) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    if (open)
      api
        .listRejected(importId)
        .then((r) => setRows(r.rows))
        .catch(() => setRows([]))
  }, [open, importId])
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Rejected rows"
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <p className="muted">
        These rows could not be used and were left out. Everything else in the file was imported.
        {count > rows.length
          ? ` Showing the first ${fmtNum(rows.length)} of ${fmtNum(count)}.`
          : ''}
      </p>
      <DataTable
        label="Rejected rows"
        columns={[
          { id: 'row', label: 'Row' },
          { id: 'reason', label: 'Reason' }
        ]}
        rows={rows.map((r) => ({ id: r.rowNumber, cells: [r.rowNumber, r.reason] }))}
      />
    </Dialog>
  )
}

function Result() {
  const { run, setActive } = useApp()
  const nav = useNavigate()
  const [showRejected, setShowRejected] = useState(false)
  const closeRejected = useCallback(() => setShowRejected(false), [])
  const r = run.result
  const stats = [
    { label: 'Rows read', value: r.rowCount },
    {
      label: 'Rejected',
      value: r.rejectedCount,
      action: r.rejectedCount ? () => setShowRejected(true) : null
    },
    { label: 'Alerts', value: r.alertCount },
    { label: 'Rules skipped', value: r.skippedRules.length }
  ]
  return (
    <div className="stack">
      <div className="cards grid--four">
        {stats.map((s) => (
          <Card key={s.label} small>
            <p className="small muted">{s.label}</p>
            <p className="stat-value">
              <CountUp to={s.value} separator="," duration={0.8} />
            </p>
            {s.action && (
              <Button variant="link" size="sm" onClick={s.action}>
                View rows
              </Button>
            )}
          </Card>
        ))}
      </div>

      {r.skippedRules.length > 0 && (
        <Notice tone="orange" icon={TriangleAlert} title="Some rules could not run on this file">
          {r.skippedRules.map((s) => (
            <p key={s.rule}>
              {s.rule}: {s.reason}
            </p>
          ))}
          <p>They were skipped instead of being treated as “all clear”.</p>
        </Notice>
      )}

      <div className="row">
        <Button
          variant="primary"
          onClick={() => {
            setActive(r.importId)
            nav('/')
          }}
        >
          Open the overview
        </Button>
        {r.alertCount > 0 && <Button onClick={() => nav('/alerts')}>Go to the alerts</Button>}
      </div>

      <RejectedDialog
        importId={r.importId}
        count={r.rejectedCount}
        open={showRejected}
        onClose={closeRejected}
      />
    </div>
  )
}

function History() {
  const { imports, activeId, setActive, removeImport } = useApp()
  const nav = useNavigate()
  const [target, setTarget] = useState(null) // the import awaiting delete confirmation
  const cancel = useCallback(() => setTarget(null), [])
  if (!imports?.length) return null
  return (
    <>
      <Card
        title="Earlier cases"
        description={`${plural(imports.length, 'case')} stored on this computer`}
      >
        <DataTable
          label="Earlier cases"
          columns={[
            { id: 'file', label: 'File' },
            { id: 'imported', label: 'Imported (UTC)' },
            { id: 'rows', label: 'Rows', right: true },
            { id: 'alerts', label: 'Alerts', right: true },
            { id: 'actions', label: <span className="sr-only">Actions</span>, right: true }
          ]}
          rows={imports.map((i) => ({
            id: i.id,
            cells: [
              <span key="f" className="row row--tight">
                {i.filename}
                {i.id === activeId && <Badge tone="blue">Open</Badge>}
              </span>,
              <span key="d" className="muted">
                {fmtImported(i.importedAt)}
              </span>,
              fmtNum(i.rowCount),
              <Badge key="a" tone={i.criticalCount ? 'red' : 'gray'}>
                {i.alertCount}
              </Badge>,
              <div key="x" className="row row--tight" style={{ justifyContent: 'flex-end' }}>
                <Button
                  size="sm"
                  onClick={() => {
                    setActive(i.id)
                    nav('/')
                  }}
                >
                  Open
                </Button>
                <Hint text="Delete this case">
                  <Button
                    size="sm"
                    iconOnly
                    leadingIcon={Trash2}
                    className="text-red-500"
                    aria-label={`Delete ${i.filename}`}
                    onClick={() => setTarget(i)}
                  />
                </Hint>
              </div>
            ]
          }))}
        />
      </Card>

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
    </>
  )
}

function FileFormat() {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <button type="button" className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <span className="card-title block">What the file needs</span>
          <span className="small muted">Four required columns, header names matched loosely</span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="fold-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <DataTable
              headless
              label="Columns"
              columns={[
                { id: 'name', label: 'Column' },
                { id: 'need', label: 'Needed' },
                { id: 'note', label: 'What it is' }
              ]}
              rows={COLUMNS.map((c) => ({
                id: c.name,
                cells: [
                  <span key="n" className="strong">
                    {c.name}
                  </span>,
                  <Badge key="b" tone={c.need === 'required' ? 'blue' : 'gray'}>
                    {c.need}
                  </Badge>,
                  <span key="t" className="muted wrap-cell block">
                    {c.note}
                  </span>
                ]
              }))}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

export default function ImportPage() {
  const { run, startImport, resetRun, canSample } = useApp()
  const busy = run.phase === 'running'
  const waiting = run.phase === 'idle' || run.phase === 'error'
  const { dot, accent } = useColors()

  const title =
    run.phase === 'done' ? 'Analysis complete' : busy ? 'Reading your logs…' : 'Import logs'

  return (
    <div className="page page--narrow">
      <PageHeader
        title={title}
        description={
          waiting
            ? 'Bring in a CSV of security logs. It is read and analysed on this computer.'
            : undefined
        }
      />

      {waiting && (
        <>
          <div className="hero">
            <div className="hero-bg">
              <DotGrid
                dotSize={4}
                gap={22}
                baseColor={dot}
                activeColor={accent}
                shockStrength={3}
              />
            </div>
            <FileUp size={32} />
            <p className="hero-title">Drop a CSV file anywhere in this window</p>
            <p className="muted">Nothing is uploaded.</p>
            <div className="row">
              <Button variant="primary" onClick={() => startImport('dialog')}>
                <FileUp size={16} />
                Choose a file
              </Button>
              {canSample && (
                <Button onClick={() => startImport('sample')}>
                  <Sparkles size={16} />
                  Use the sample dataset
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      {(busy || run.phase === 'done') && <Tracker />}
      {run.phase === 'done' && <Result />}

      {run.phase === 'done' && (
        <div>
          <Button size="sm" onClick={resetRun}>
            Import another file
          </Button>
        </div>
      )}

      <History />

      {waiting && <FileFormat />}
    </div>
  )
}
