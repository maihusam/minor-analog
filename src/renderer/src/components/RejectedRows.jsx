// The rows of a case that could not be used, with the reason for each.
import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { fmtNum } from '../lib/format.js'
import { Button, DataTable, Dialog } from './ui.jsx'

/** `item` is the case to show, or null while the window is closed. */
export function RejectedRows({ item, onClose }) {
  const [rows, setRows] = useState([])
  const id = item?.id

  useEffect(() => {
    if (!id) return
    let live = true
    setRows([])
    api
      .listRejected(id)
      .then((r) => live && setRows(r.rows))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])

  return (
    <Dialog
      open={!!item}
      onClose={onClose}
      size="lg"
      title="Rejected rows"
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <p className="muted dialog-lede">
        These rows of {item?.filename} could not be used and were left out. Everything else in the
        file was imported.
        {item && rows.length > 0 && item.rejectedCount > rows.length
          ? ` Showing the first ${fmtNum(rows.length)} of ${fmtNum(item.rejectedCount)}.`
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
