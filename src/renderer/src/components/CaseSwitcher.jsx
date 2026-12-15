// The open case, shown where a workspace switcher normally sits: under the logo.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronsUpDown, FileText, Plus } from 'lucide-react'
import { Dialog as AriaDialog, DialogTrigger, Pressable } from 'react-aria-components'
import { Popover } from '@animate-ui/react/primitives/react-aria/popover'
import { useApp } from '../state/AppState.jsx'
import { fmtImported, fmtNum, plural } from '../lib/format.js'

export function CaseSwitcher() {
  const { imports, active, setActive } = useApp()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  if (!active) return null

  const pick = (fn) => () => {
    setOpen(false)
    fn()
  }

  return (
    <div className="case">
      <DialogTrigger isOpen={open} onOpenChange={setOpen}>
        <Pressable>
          <button type="button" className="case-card">
            <span className="case-icon">
              <FileText size={16} />
            </span>
            <span className="grow">
              <span className="case-label">Open case</span>
              <span className="case-name truncate">{active.filename}</span>
              <span className="case-meta truncate">
                {fmtNum(active.rowCount)} rows · {plural(active.alertCount, 'alert')}
              </span>
            </span>
            <ChevronsUpDown size={14} className="muted" />
          </button>
        </Pressable>

        <Popover className="pop pop--cases" placement="bottom start" offset={6}>
          <AriaDialog aria-label="Switch case">
            <p className="small muted case-heading">Switch case</p>
            <div className="case-list">
              {imports.map((i) => (
                <button
                  type="button"
                  key={i.id}
                  className="case-row"
                  aria-current={i.id === active.id}
                  onClick={pick(() => setActive(i.id))}
                >
                  <span className="grow">
                    <span className="case-name truncate">{i.filename}</span>
                    <span className="case-meta truncate">
                      {fmtImported(i.importedAt)} · {plural(i.alertCount, 'alert')}
                    </span>
                  </span>
                  {i.id === active.id && <Check size={16} className="case-tick" />}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="case-row case-new"
              onClick={pick(() => nav('/import'))}
            >
              <Plus size={16} />
              Import another file
            </button>
          </AriaDialog>
        </Popover>
      </DialogTrigger>
    </div>
  )
}
