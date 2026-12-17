/* eslint-disable react-refresh/only-export-components -- the hook and its provider belong together */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { STATUS_LABEL } from '../lib/format.js'
import { toaster } from '../components/toaster.jsx'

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

const TOAST_TYPE = { info: 'info', ok: 'success', error: 'error' }
const IDLE = { phase: 'idle', stage: null, result: null, error: null, stageTimes: {} }

export function AppStateProvider({ children }) {
  const [imports, setImports] = useState(null) // null while the first load is running
  const [activeId, setActiveIdState] = useState(() => Number(safeGet('lg-active')) || null)
  const [summary, setSummary] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [ollama, setOllama] = useState(null)
  const [canSample, setCanSample] = useState(false)
  const [run, setRun] = useState(IDLE)
  const [explain, setExplain] = useState(null)

  const activeRef = useRef(activeId)
  activeRef.current = activeId

  // ---- toasts -------------------------------------------------------------
  const toast = useCallback((t) => {
    toaster.create({
      title: t.title,
      description: t.body,
      type: TOAST_TYPE[t.tone] || 'info',
      action: t.action,
      group: t.group,
      duration: t.duration ?? 5200,
      closable: true
    })
  }, [])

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

  // first load
  useEffect(() => {
    ;(async () => {
      const list = await refreshImports()
      const current = activeRef.current
      if (!list.some((i) => i.id === current)) setActive(list[0]?.id ?? null)
    })()
    api
      .appInfo()
      .then((info) => setCanSample(info.sample))
      .catch(() => {})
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
    // the first stage means a file was really chosen: only now does the screen change
    const offStage = api.onImportStage(({ stage, ...news }) =>
      setRun((r) => {
        if (!stage) return { ...r, ...news }
        const from = stage === 'reading' ? IDLE : r
        const stageTimes = { ...from.stageTimes, [stage]: Date.now() }
        return {
          ...from,
          ...news,
          phase: 'running',
          stage,
          stageTimes
        }
      })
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
  const busy = useRef(false) // the file window is open, or an import is running
  const startImport = useCallback(
    async (kind, path) => {
      if (busy.current) return null
      busy.current = true
      try {
        const result =
          kind === 'sample'
            ? await api.importSample()
            : kind === 'path'
              ? await api.importPath(path)
              : await api.importFile()
        if (!result) return null // the file window was closed: nothing changes
        await refreshImports()
        setActive(result.importId)
        setRun((r) => ({ ...r, phase: 'done', stage: 'done', result }))
        return result
      } catch (err) {
        // a file refused before its first stage must not carry the last file's name
        setRun((r) => ({
          ...(r.phase === 'running' ? r : IDLE),
          phase: 'error',
          error: err.message
        }))
        return null
      } finally {
        busy.current = false
      }
    },
    [refreshImports, setActive]
  )

  const resetRun = useCallback(() => setRun(IDLE), [])

  const removeImport = useCallback(
    async (id) => {
      await api.deleteImport(id)
      setRun((r) => (r.result?.importId === id ? IDLE : r))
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
        return true
      } catch (err) {
        toast({ title: 'Could not save', body: err.message, tone: 'error' })
        refreshActive()
        return false
      }
    },
    [refreshActive, toast]
  )

  // every status change is confirmed once it is saved, and can be taken back
  const changeStatus = useCallback(
    async (alert, next, onUndo) => {
      if (alert.status === next) return
      if (!(await updateAlert(alert.id, { status: next }))) return
      toast({
        title: `Status changed to ${STATUS_LABEL[next]}`,
        body: alert.title,
        tone: 'ok',
        group: 'status', // only the newest change can be undone
        action: {
          label: 'Undo',
          onClick: () => {
            updateAlert(alert.id, { status: alert.status })
            onUndo?.()
          }
        }
      })
    },
    [updateAlert, toast]
  )

  const value = useMemo(
    () => ({
      imports,
      activeId,
      // nothing has been analysed yet: every screen shows the same welcome
      firstRun: imports?.length === 0 && run.phase !== 'running',
      active: imports?.find((i) => i.id === activeId) ?? null,
      summary,
      alerts,
      ollama,
      canSample,
      run,
      explain,
      setActive,
      refreshImports,
      refreshActive,
      refreshOllama,
      startImport,
      resetRun,
      removeImport,
      updateAlert,
      changeStatus,
      toast
    }),
    [
      imports,
      activeId,
      summary,
      alerts,
      ollama,
      canSample,
      run,
      explain,
      setActive,
      refreshImports,
      refreshActive,
      refreshOllama,
      startImport,
      resetRun,
      removeImport,
      updateAlert,
      changeStatus,
      toast
    ]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
