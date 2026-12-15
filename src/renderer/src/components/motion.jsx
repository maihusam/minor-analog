// Shared motion: one entrance used everywhere, and placeholders while data loads.
// App.jsx wraps the app in MotionConfig, so "reduce motion" switches movement off.
import { motion } from 'motion/react'
import { EASE } from '../lib/ease.js'

/** Fades and lifts its content in. `order` staggers siblings. */
export function Rise({ order = 0, className, children, ...rest }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: order * 0.06, ease: EASE }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export function Skeleton({ rows = 3, height = 96, className }) {
  return (
    <div className={className || 'page'} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="shimmer" style={{ height }} />
      ))}
    </div>
  )
}
