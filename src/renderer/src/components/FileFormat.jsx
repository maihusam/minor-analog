// "What the file needs": a small icon button, and the window it opens.
import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Check,
  Clock,
  Copy,
  File,
  Globe,
  Info,
  MapPin,
  MessageSquare,
  Plug,
  User
} from 'lucide-react'
import { useApp } from '../state/AppState.jsx'
import { Button, Dialog, Hint } from './ui.jsx'

const REQUIRED = [
  { name: 'Timestamp', Icon: Clock, note: 'When it happened. Read as UTC if no zone is given.' },
  { name: 'User', Icon: User, note: 'The account name.' },
  { name: 'ClientIP', Icon: Globe, note: 'The address it came from.' },
  {
    name: 'EventType',
    Icon: Activity,
    note: 'What happened: login failed, file access, shutdown…'
  }
]

const OPTIONAL = [
  { name: 'DestinationPort', Icon: Plug, note: 'Lets Analog spot port scans.' },
  { name: 'Location', Icon: MapPin, note: 'Lets Analog spot one account in two places.' },
  { name: 'FilePath', Icon: File, note: 'Lets Analog spot access to restricted files.' },
  { name: 'Message', Icon: MessageSquare, note: 'Shown as extra detail in the evidence.' }
]

const HEADER_ROW = [...REQUIRED, ...OPTIONAL].map((c) => c.name).join(',')

function CopyHeader() {
  const { toast } = useApp()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(HEADER_ROW)
      setCopied(true)
    } catch {
      toast({ title: 'Could not copy', body: HEADER_ROW, tone: 'error' })
    }
  }

  return (
    <Button onClick={copy}>
      {copied ? <Check size={14} /> : <Copy size={14} />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy header row'}</span>
    </Button>
  )
}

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
      <Dialog
        roomy
        open={open}
        onClose={close}
        size="lg"
        title="What the file needs"
        description="A CSV file with a header row."
        footer={
          <>
            <p className="small muted grow">
              Other names work too, such as “username” or “source ip”.
            </p>
            <CopyHeader />
          </>
        }
      >
        <h3 className="needs-title">Must have</h3>
        <ul className="needs-cards">
          {REQUIRED.map(({ name, Icon, note }) => (
            <li key={name}>
              <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
              <div>
                <p className="strong">{name}</p>
                <p className="small muted">{note}</p>
              </div>
            </li>
          ))}
        </ul>
        <h3 className="needs-title">Nice to have</h3>
        <ul className="needs-list">
          {OPTIONAL.map(({ name, Icon, note }) => (
            <li key={name}>
              <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
              <p className="strong">{name}</p>
              <p className="small muted">{note}</p>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  )
}
