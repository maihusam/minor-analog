import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  CircleDot,
  Eye,
  FileUp,
  LayoutGrid,
  Search,
  TextSearch,
  Keyboard
} from 'lucide-react'
import { Kbd } from '@/components/base/kbd/kbd'
import { Rise } from './motion.jsx'
import { Dialog } from './ui.jsx'

const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'

// One action per row. Keys in `keys` are pressed together.
const GROUPS = [
  {
    title: 'Works everywhere',
    rows: [
      { Icon: Search, what: 'Search for anything', keys: [MOD, 'K'] },
      { Icon: FileUp, what: 'Import a log file', keys: [MOD, 'O'] },
      { Icon: LayoutGrid, what: 'Overview, Timeline, Alerts, Import', keys: [MOD, '1 to 4'] },
      { Icon: Keyboard, what: 'Show this help', keys: ['?'] }
    ]
  },
  {
    title: 'While reading alerts',
    rows: [
      { Icon: ArrowDown, what: 'Go to the next alert', keys: ['J'] },
      { Icon: ArrowUp, what: 'Go to the previous alert', keys: ['K'] },
      { Icon: CircleDot, what: 'Mark it New', keys: ['1'] },
      { Icon: Eye, what: 'Mark it Investigating', keys: ['2'] },
      { Icon: CircleCheck, what: 'Mark it Resolved', keys: ['3'] },
      { Icon: TextSearch, what: 'Search the list', keys: ['/'] }
    ]
  }
]

export function Shortcuts({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="lg">
      <p className="muted">Press the key shown on the right. A + means hold both together.</p>
      <div className="keys">
        {GROUPS.map((g, n) => (
          <Rise key={g.title} order={n + 1} className="keys-group">
            <p className="keys-title">{g.title}</p>
            {g.rows.map(({ Icon, what, keys }) => (
              <div key={what} className="keys-row">
                <Icon size={15} />
                <span className="grow">{what}</span>
                <span className="keys-combo">
                  {keys.map((k, i) => (
                    <span key={k} className="keys-combo">
                      {i > 0 && <span className="muted">+</span>}
                      <Kbd>{k}</Kbd>
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </Rise>
        ))}
      </div>
    </Dialog>
  )
}
