/* eslint-disable react-refresh/only-export-components -- the toaster instance and its component belong together */
// Short messages at the bottom of the window: one line each, with the time left
// drawn as a ring around the close button.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'

const ICON = { success: CircleCheck, error: CircleAlert, info: Info }
const LIMIT = 3

let items = []
let count = 0
const listeners = new Set()

const set = (next) => {
  items = next
  listeners.forEach((fn) => fn())
}
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const dismiss = (id) => set(items.filter((t) => t.id !== id))

export const toaster = {
  /** A toast with a `group` takes the place of the one from that group still on screen. */
  create: (toast) => {
    const rev = ++count
    const old = toast.group && items.find((t) => t.group === toast.group)
    if (old) set(items.map((t) => (t === old ? { ...toast, id: old.id, rev } : t)))
    else set([...items, { ...toast, id: rev, rev }].slice(-LIMIT))
  }
}

/** Calls `done` after `ms`, not counting the time spent paused. */
function useCountdown(ms, paused, done) {
  const left = useRef(ms)
  const finish = useRef(done)
  useEffect(() => {
    finish.current = done
  })
  useEffect(() => {
    if (paused) return
    const from = performance.now()
    const timer = setTimeout(() => finish.current(), left.current)
    return () => {
      clearTimeout(timer)
      left.current -= performance.now() - from
    }
  }, [paused])
}

function Message({ toast, paused, onClose }) {
  const { title, description, type, action, duration } = toast
  const Icon = ICON[type] ?? Info
  useCountdown(duration, paused, onClose)

  return (
    <>
      <Icon className="pill-icon" size={20} aria-hidden="true" />
      <p className="pill-text" role={type === 'error' ? 'alert' : undefined}>
        <b>{title}</b>
        {description && <span title={description}>{description}</span>}
      </p>
      {action && (
        <button
          type="button"
          className="pill-action"
          onClick={() => {
            onClose()
            action.onClick()
          }}
        >
          {action.label}
        </button>
      )}
      <button type="button" className="pill-close" aria-label="Close message" onClick={onClose}>
        <svg viewBox="0 0 26 26" aria-hidden="true" style={{ animationDuration: `${duration}ms` }}>
          <circle cx="13" cy="13" r="12" pathLength="1" />
        </svg>
        <X size={14} strokeWidth={2.2} />
      </button>
    </>
  )
}

export function Toaster() {
  const shown = useSyncExternalStore(subscribe, () => items)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused

  // a message removed from under the pointer or the focus reports neither leaving nor blur
  const close = (id) => {
    setHovered(false)
    setFocused(false)
    dismiss(id)
  }

  return (
    // the attribute keeps messages usable, and announced, while a dialog is open
    <div
      className="pills"
      role="region"
      aria-label="Messages"
      aria-live="polite"
      data-react-aria-top-layer="true"
      data-paused={paused ? '' : undefined}
      onPointerOver={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <AnimatePresence>
        {shown.map((t) => (
          <motion.div
            key={t.id}
            layout="position"
            className="pill"
            data-type={t.type}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            <Message key={t.rev} toast={t} paused={paused} onClose={() => close(t.id)} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
