import { useEffect, useRef, useState } from 'react'
import { NAME_READY, dotsToA } from '../lib/logo.js'

const FONT = "'Archivo Variable'"
const LEAVE = NAME_READY + 0.5 // the app is built behind the still name, then shown
const FADE = 0.45
const SEEN = 'analog-opened' // kept until the window closes, so a reload does not replay it

const wanted = () =>
  !sessionStorage.getItem(SEEN) &&
  !new URLSearchParams(location.search).has('still') &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches

/** Plays the logo once when the app starts. Any key or click skips it. */
export function Opening({ children }) {
  const [stage, setStage] = useState(() => (wanted() ? 'playing' : 'done'))
  const canvas = useRef(null)
  const playing = stage !== 'done'

  useEffect(() => {
    if (!playing) return
    const el = canvas.current
    let frame = 0
    let last = 0
    let time = 0
    let built = false
    const build = () => {
      if (!built) setStage('leaving')
      built = true
    }
    const skip = (e) => {
      if (
        e.type === 'keydown' &&
        (e.repeat || ['Control', 'Alt', 'Shift', 'Meta', 'F11'].includes(e.key))
      )
        return
      build()
      time = Math.max(time, LEAVE)
    }
    const draw = (now) => {
      // a busy moment while the app starts slows the film down instead of skipping part of it
      time += Math.min(0.034, last ? (now - last) / 1000 : 0)
      last = now
      const ratio = window.devicePixelRatio || 1
      const width = Math.round(el.clientWidth * ratio)
      const height = Math.round(el.clientHeight * ratio)
      if (el.width !== width || el.height !== height) Object.assign(el, { width, height })
      const gone = Math.max(0, time - LEAVE) / FADE
      if (gone >= 1) {
        sessionStorage.setItem(SEEN, '1')
        setStage('done')
        return
      }
      if (!gone) dotsToA(el, time, { color: getComputedStyle(el).color, font: FONT })
      el.style.opacity = 1 - gone
      if (time >= NAME_READY) build()
      frame = requestAnimationFrame(draw)
    }
    let stopped = false
    document.fonts
      .load(`800 100px ${FONT}`)
      .catch(() => {})
      .then(() => {
        if (!stopped) frame = requestAnimationFrame(draw)
      })
    window.addEventListener('keydown', skip)
    el.addEventListener('pointerdown', skip)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', skip)
      el.removeEventListener('pointerdown', skip)
    }
  }, [playing])

  return (
    <>
      {stage !== 'playing' && children}
      {playing && <canvas ref={canvas} className="opening" role="img" aria-label="Analog" />}
    </>
  )
}
