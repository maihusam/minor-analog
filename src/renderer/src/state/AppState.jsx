/* eslint-disable react-refresh/only-export-components -- the hook and its provider belong together */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const safeGet = (k) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const safeSet = (k, v) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* storage can be unavailable; the app works without it */
  }
}

const IDLE = { phase: 'idle', stage: null, result: null, error: null, stageTimes: {} }

export function AppStateProvider({ children }) {
  const [imports, setImports] = useState(null) // null while the first load is running
  const [activeId, setActiveIdState] = useState(() => Number(safeGet('lg-active')) || null)
  const [summary, setSummary] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [ollama, setOllama] = useState(null)
  const [settings, setSettings] = useState(null)
  const [run, setRun] = useState(IDLE)
  const [explain, setExplain] = useState(null)
  const [toasts, setToasts] = useState([])

  const activeRef = useRef(activeId)
  activeRef.current = activeId

  // ---- toasts -------------------------------------------------------------
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (t) => {
      const id = Math.random().toString(36).slice(2)
      setToasts((list) => [...list.slice(-3), { id, tone: 'info', ...t }])
      setTimeout(() => dismissToast(id), t.duration ?? 5200)
    },
    [dismissToast]
  )

  // ---- data ---------------------------------------------------------------
  const refreshImports = useCallback(async () => {
    const list = await api.listImports()
    setImports(list)
    return list
  }, [])

  const refreshActive = useCallback(async (id = activeRef.current) => {
    if (!id) {
      setSummary(null)
      setAlerts([])
      return
    }
    try {
      const [s, a] = await Promise.all([api.getSummary(id), api.listAlerts({ importId: id })])
      if (id !== activeRef.current) return
      setSummary(s)
      setAlerts(a.rows)
    } catch {
      /* the import may have just been deleted */
    }
  }, [])

  const setActive = useCallback((id) => {
    activeRef.current = id
    setActiveIdState(id)
    if (id) safeSet('lg-active', String(id))
  }, [])

  const refreshOllama = useCallback(async () => {
    try {
      setOllama(await api.ollamaStatus())
    } catch {
      setOllama({ running: false, models: [], modelInstalled: false, model: '' })
    }
  }, [])

  const saveSettings = useCallback(
    async (patch) => {
      setSettings(await api.setSettings(patch))
      refreshOllama()
    },
    [refreshOllama]
  )

  // first load
  useEffect(() => {
    ;(async () => {
      const list = await refreshImports()
      const current = activeRef.current
      if (!list.some((i) => i.id === current)) setActive(list[0]?.id ?? null)
      setSettings(await api.getSettings())
    })()
    refreshOllama()
    const poll = setInterval(refreshOllama, 10000)
    return () => clearInterval(poll)
  }, [refreshImports, refreshOllama, setActive])

  useEffect(() => {
    refreshActive(activeId)
  }, [activeId, refreshActive])

  // events pushed from the main process
  useEffect(() => {
    let lastRefresh = 0
    const offStage = api.onImportStage(({ stage }) =>
      setRun((r) => ({ ...r, stage, stageTimes: { ...r.stageTimes, [stage]: Date.now() } }))
    )
    const offProgress = api.onExplainProgress((p) => {
      setExplain(p)
      const now = Date.now()
      if (p.importId === activeRef.current && now - lastRefresh > 700) {
        lastRefresh = now
        api
          .listAlerts({ importId: p.importId })
          .then((a) => p.importId === activeRef.current && setAlerts(a.rows))
      }
    })
    const offDone = api.onExplainDone(({ importId }) => {
      setExplain(null)
      if (importId === activeRef.current) refreshActive(importId)
    })
    return () => {
      offStage()
      offProgress()
      offDone()
    }
  }, [refreshActive])

  // ---- actions ------------------------------------------------------------
  const startImport = useCallback(
    async (kind, path) => {
      if (run.phase === 'running') return null
      setRun({
        phase: 'running',
        stage: 'reading',
        result: null,
        error: null,
        stageTimes: { reading: Date.now() }
      })
      try {
        const result =
          kind === 'sample'
            ? await api.importSample()
            : kind === 'path'
              ? await api.importPath(path)
              : await api.importFile()
        if (!result) {
          setRun(IDLE)
          return null
        }
        await refreshImports()
        setActive(result.importId)
        setRun((r) => ({ ...r, phase: 'done', stage: 'done', result }))
        return result
      } catch (err) {
        setRun((r) => ({ ...r, phase: 'error', error: err.message }))
        return null
      }
    },
    [run.phase, refreshImports, setActive]
  )

  const resetRun = useCallback(() => setRun(IDLE), [])

  const removeImport = useCallback(
    async (id) => {
      await api.deleteImport(id)
      const list = await refreshImports()
      if (activeRef.current === id) setActive(list[0]?.id ?? null)
      toast({ title: 'Import deleted', tone: 'info' })
    },
    [refreshImports, setActive, toast]
  )

  const updateAlert = useCallback(
    async (id, patch) => {
      if (patch.status) {
        setAlerts((list) => list.map((a) => (a.id === id ? { ...a, status: patch.status } : a)))
      }
      try {
        await api.updateAlert(id, patch)
        if (patch.status) {
          const s = await api.getSummary(activeRef.current)
          setSummary(s)
        }
      } catch (err) {
        toast({ title: 'Could not save', body: err.message, tone: 'error' })
        refreshActive()
      }
    },
    [refreshActive, toast]
  )

  const value = useMemo(
    () => ({
      imports,
      activeId,
      active: imports?.find((i) => i.id === activeId) ?? null,
      summary,
      alerts,
      ollama,
      settings,
      run,
      explain,
      toasts,
      setActive,
      refreshImports,
      refreshActive,
      refreshOllama,
      saveSettings,
      startImport,
      resetRun,
      removeImport,
      updateAlert,
      toast,
      dismissToast
    }),
    [
      imports,
      activeId,
      summary,
      alerts,
      ollama,
      settings,
      run,
      explain,
      toasts,
      setActive,
      refreshImports,
      refreshActive,
      refreshOllama,
      saveSettings,
      startImport,
      resetRun,
      removeImport,
      updateAlert,
      toast,
      dismissToast
    ]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
