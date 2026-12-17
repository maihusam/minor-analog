// Mounts the 3D stage behind the app and keeps it in step with the current screen.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { useReducedMotion } from 'motion/react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Stage } from './Stage.js'
import { hovered } from './hovered.js'

const NONE = []

export function StageCanvas({ scroller }) {
  const { activeId, alerts, firstRun } = useApp()
  const { pathname } = useLocation()
  const { resolvedTheme } = useTheme()
  const still = useReducedMotion()
  const nav = useNavigate()
  const canvas = useRef(null)
  const line = useRef(null)
  const tip = useRef(null)
  const [stage, setStage] = useState(null)
  const [found, setFound] = useState(null) // { importId, places, alerts }
  const hover = useSyncExternalStore(hovered.subscribe, hovered.get)
  const go = useRef(nav)

  useEffect(() => {
    go.current = nav
  })

  useEffect(() => {
    let made
    try {
      made = new Stage(canvas.current, {
        line: line.current,
        tip: tip.current,
        still,
        onPick: (id) => go.current(`/alerts/${id}`)
      })
    } catch {
      return // no WebGL: every screen works without the scene
    }
    setStage(made)
    return () => {
      made.dispose()
      setStage(null)
    }
  }, [still])

  useEffect(() => {
    if (!activeId) return
    let live = true
    api
      .getPlaces(activeId)
      .then((p) => live && setFound({ importId: activeId, ...p }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [activeId])

  useEffect(() => {
    stage?.setTheme(resolvedTheme === 'dark' ? 'dark' : 'light')
  }, [stage, resolvedTheme])

  const known = found?.importId === activeId ? found : null
  useEffect(() => {
    stage?.setAlerts(alerts)
    stage?.setPlaces(known?.alerts ?? NONE, known?.places ?? NONE)
  }, [stage, alerts, known])

  const [, screen, id] = pathname.split('/')
  const name =
    firstRun || screen === ''
      ? 'horizon'
      : screen !== 'alerts'
        ? 'none'
        : activeId
          ? 'side'
          : 'horizon'
  // the Earth is shown only when the log names places the app knows
  const globe = !!known?.places.length
  const pick = screen === 'alerts' ? Number(id) || null : hover

  useEffect(() => {
    stage?.setView({ name, globe, pick })
  }, [stage, name, globe, pick, alerts])

  useEffect(() => {
    const el = scroller.current
    if (!stage || !el) return
    const sync = () => stage.setScroll(el.scrollTop)
    sync()
    el.addEventListener('scroll', sync, { passive: true })
    return () => el.removeEventListener('scroll', sync)
  }, [stage, scroller])

  return (
    <>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      <svg className="stage-line" aria-hidden="true">
        <polyline ref={line} fill="none" />
      </svg>
      <div ref={tip} className="stage-tip" hidden />
    </>
  )
}
