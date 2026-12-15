// The local model is fixed, so this says nothing while it works. It appears only
// when explanations are being written, have just finished, or cannot be written.
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, RotateCw, TriangleAlert } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Dialog as AriaDialog, DialogTrigger, Pressable } from 'react-aria-components'
import { Popover } from '@animate-ui/react/primitives/react-aria/popover'
import { Button } from './ui.jsx'
import { useApp } from '../state/AppState.jsx'

const RADIUS = 7
const LENGTH = 2 * Math.PI * RADIUS

function Ring({ share }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" className="ai-ring" aria-hidden="true">
      <circle cx="9" cy="9" r={RADIUS} />
      <motion.circle
        cx="9"
        cy="9"
        r={RADIUS}
        strokeDasharray={LENGTH}
        initial={{ strokeDashoffset: LENGTH }}
        animate={{ strokeDashoffset: LENGTH * (1 - share) }}
      />
    </svg>
  )
}

function Unavailable({ ollama }) {
  const { refreshOllama, toast } = useApp()
  const command = ollama.running ? `ollama pull ${ollama.model}` : 'ollama serve'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command)
      toast({ title: 'Command copied', body: command, tone: 'ok' })
    } catch {
      toast({ title: 'Could not copy', body: command, tone: 'error' })
    }
  }

  return (
    <DialogTrigger>
      <Pressable>
        <button type="button" className="ai-line ai-line--warn">
          <TriangleAlert size={16} />
          AI explanations off
        </button>
      </Pressable>
      <Popover className="pop" placement="top start" offset={8}>
        <AriaDialog className="stack" aria-label="AI explanations are off">
          <p className="strong">
            {ollama.running ? 'The model is not installed' : 'Ollama is not running'}
          </p>
          <p className="small muted">
            Rules and alerts still work, with standard descriptions. To turn explanations on, run
            this in a terminal:
          </p>
          <code className="ai-command">{command}</code>
          <div className="row">
            <Button size="sm" onClick={copy}>
              <Copy size={12} />
              Copy
            </Button>
            <Button size="sm" onClick={refreshOllama}>
              <RotateCw size={12} />
              Check again
            </Button>
          </div>
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  )
}

export function AiStatus() {
  const { ollama, explain } = useApp()
  const [done, setDone] = useState(false)
  const wasExplaining = useRef(false)

  // a short tick after the last explanation lands
  useEffect(() => {
    if (explain) {
      wasExplaining.current = true
      setDone(false)
      return
    }
    if (!wasExplaining.current) return
    wasExplaining.current = false
    setDone(true)
    const timer = setTimeout(() => setDone(false), 2500)
    return () => clearTimeout(timer)
  }, [explain])

  const off = ollama && (!ollama.running || !ollama.modelInstalled)
  const state = off ? 'off' : explain ? 'busy' : done ? 'done' : null

  return (
    <div aria-live="polite">
      <AnimatePresence mode="wait">
        {state && (
          <motion.div
            key={state}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {state === 'off' && <Unavailable ollama={ollama} />}
            {state === 'busy' && (
              <p className="ai-line">
                <Ring share={explain.total ? explain.done / explain.total : 0} />
                Explaining {explain.done}/{explain.total}
              </p>
            )}
            {state === 'done' && (
              <p className="ai-line ai-line--done">
                <Check size={16} />
                Explanations ready
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
