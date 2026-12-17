// "What the file needs": a small icon button, and the window it opens.
import { useCallback, useState } from 'react'
import { Info } from 'lucide-react'
import { DataTable, Dialog, Hint } from './ui.jsx'

const COLUMNS = [
  { name: 'Timestamp', required: true, note: 'When it happened, read as UTC if no zone is given' },
  { name: 'User', required: true, note: 'Account name' },
  { name: 'ClientIP', required: true, note: 'Source address' },
  {
    name: 'EventType',
    required: true,
    note: 'Login failed, login success, connection, file access, shutdown…'
  },
  { name: 'DestinationPort', note: 'Unlocks the port scan rule (R3)' },
  { name: 'Location', note: 'Unlocks the location change rule (R5)' },
  { name: 'FilePath', note: 'Unlocks the restricted file rule (R7)' },
  { name: 'Service, Message', note: 'Shown as context in the evidence' }
]

export function FileFormat() {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])

  return (
    <>
      <Hint text="What the file needs">
        <button
          type="button"
          className="tool"
          aria-label="What the file needs"
          onClick={() => setOpen(true)}
        >
          <Info size={18} />
        </button>
      </Hint>
      <Dialog open={open} onClose={close} size="lg" title="What the file needs">
        <p className="muted dialog-lede">
          A CSV with these columns. Header names are matched loosely.
        </p>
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
              <span key="n" className="strong nowrap">
                {c.name}
              </span>,
              <span key="r" className={c.required ? 'need need--required' : 'need'}>
                {c.required ? 'Required' : 'Optional'}
              </span>,
              <span key="t" className="muted wrap-cell">
                {c.note}
              </span>
            ]
          }))}
        />
      </Dialog>
    </>
  )
}
