import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { STAGE_MS } from './config.js'
import { runImport, UserError } from './importer.js'
import { explainAlerts, generateExplanation, getOllamaStatus } from './llm.js'
import { buildReportHtml } from './report.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const int = (v, name) => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1) throw new UserError(`Invalid ${name}.`)
  return n
}

/**
 * Window buttons drawn over the app's own top bar. They have no background of their own,
 * so whatever the app draws there, such as the shade behind a dialog, shows through.
 */
export const titleBar = (dark) => ({
  color: '#00000000',
  symbolColor: dark ? '#f1f2f2' : '#141516',
  height: 55
})

export function registerIpc({ db, getWindow }) {
  const send = (channel, payload) => {
    const win = getWindow()
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
  }

  const handle = (channel, fn) =>
    ipcMain.handle(channel, async (_event, arg) => {
      try {
        return { ok: true, data: await fn(arg ?? {}) }
      } catch (err) {
        if (!(err instanceof UserError)) console.error(`[${channel}]`, err)
        return {
          ok: false,
          error: err instanceof UserError ? err.message : 'Something went wrong. Please try again.'
        }
      }
    })

  let importing = false
  const explainJobs = new Map() // importId -> { stop: boolean }

  function startExplain(importId, ids) {
    if (explainJobs.has(importId) || !ids.length) return false
    const job = { stop: false }
    explainJobs.set(importId, job)
    explainAlerts(db, ids, {
      importId,
      shouldStop: () => job.stop,
      emit: (p) => send('explain:progress', p)
    })
      .catch((err) => console.error('[explain]', err))
      .finally(() => {
        explainJobs.delete(importId)
        send('explain:done', { importId })
      })
    return true
  }

  async function doImport(filePath) {
    if (importing) throw new UserError('An import is already running.')
    importing = true
    let shownAt = 0
    let least = 0 // how long the stage on screen has to stay there
    const showStage = async (p) => {
      if (!p.stage) return send('import:stage', p) // news about the current stage
      const left = shownAt + least - Date.now()
      if (left > 0) await sleep(left)
      shownAt = Date.now()
      least = STAGE_MS[p.stage]
      send('import:stage', p)
      await sleep(50) // let the window draw it before a heavy step blocks this process
    }
    try {
      const result = await runImport({ db, filePath }, showStage)
      await showStage({ stage: 'done' })
      await sleep(STAGE_MS.done) // long enough to see the result
      startExplain(result.importId, db.pendingExplainIds(result.importId))
      return result
    } finally {
      importing = false
    }
  }

  handle('import:file', async () => {
    const win = getWindow()
    const pick = await dialog.showOpenDialog(win, {
      title: 'Choose a log file',
      properties: ['openFile'],
      filters: [{ name: 'CSV log files', extensions: ['csv'] }]
    })
    if (pick.canceled || !pick.filePaths[0]) return null
    return doImport(pick.filePaths[0])
  })

  handle('app:info', () => ({ sample: !app.isPackaged }))

  handle('import:sample', () => {
    if (app.isPackaged) throw new UserError('The sample dataset is not part of this build.')
    const found = join(app.getAppPath(), 'sample-data', 'logs.csv')
    if (!existsSync(found)) throw new UserError('The sample dataset was not found.')
    return doImport(found)
  })

  handle('import:path', ({ path }) => {
    if (typeof path !== 'string' || !path) throw new UserError('No file was provided.')
    return doImport(path)
  })

  handle('imports:list', () => db.listImports())

  handle('imports:delete', ({ id }) => {
    const importId = int(id, 'import')
    const job = explainJobs.get(importId)
    if (job) job.stop = true
    return db.deleteImport(importId)
  })

  handle('summary:get', ({ importId }) => db.getSummary(int(importId, 'import')))

  handle('stats:get', ({ importId }) => db.getStats(int(importId, 'import')))

  handle('places:get', ({ importId }) => db.getPlaces(int(importId, 'import')))

  handle('timeline:get', ({ importId, from, to }) =>
    db.getTimeline(
      int(importId, 'import'),
      Number.isFinite(from) ? from : null,
      Number.isFinite(to) ? to : null
    )
  )

  handle('alerts:list', (q) =>
    db.listAlerts({
      importId: int(q.importId, 'import'),
      severity: q.severity || undefined,
      ruleId: q.ruleId || undefined,
      status: q.status || undefined,
      search: typeof q.search === 'string' ? q.search.trim().slice(0, 100) : undefined,
      sort: q.sort === 'time' ? 'time' : 'severity',
      entity: typeof q.entity === 'string' ? q.entity.slice(0, 100) : undefined
    })
  )

  handle('alerts:detail', ({ alertId }) => {
    const found = db.getAlert(int(alertId, 'alert'))
    if (!found) throw new UserError('That alert no longer exists.')
    return found
  })

  handle('alerts:normal', ({ alertId }) => {
    const found = db.getNormal(int(alertId, 'alert'))
    if (!found) throw new UserError('That alert no longer exists.')
    return found
  })

  handle('alerts:update', ({ alertId, status, note }) => {
    db.updateAlert(int(alertId, 'alert'), { status, note })
    return true
  })

  handle('rejected:list', ({ importId, offset }) =>
    db.listRejected({ importId: int(importId, 'import'), offset: Number(offset) || 0 })
  )

  handle('explain:retry', async ({ alertId }) => {
    const found = db.getAlert(int(alertId, 'alert'))
    if (!found) throw new UserError('That alert no longer exists.')
    const settings = db.getSettings()
    const status = await getOllamaStatus(settings)
    if (!status.running) throw new UserError('Ollama is not running. Start it and try again.')
    if (!status.modelInstalled)
      throw new UserError(`Model "${settings.model}" is not installed in Ollama.`)
    try {
      const result = await generateExplanation(found.alert, settings)
      db.saveExplanation({ alertId: found.alert.id, ...result })
    } catch (err) {
      throw new UserError(`The model could not explain this alert (${err.message}).`)
    }
    return db.getAlert(found.alert.id).explanation
  })

  handle('explain:start', async ({ importId, regenerate }) => {
    const id = int(importId, 'import')
    if (regenerate) {
      const settings = db.getSettings()
      const status = await getOllamaStatus(settings)
      if (!status.running) throw new UserError('Ollama is not running. Start it and try again.')
      if (!status.modelInstalled)
        throw new UserError(`Model "${settings.model}" is not installed in Ollama.`)
    }
    const ids = regenerate ? db.alertIdsByImport(id) : db.pendingExplainIds(id)
    return { started: startExplain(id, ids), total: ids.length }
  })

  handle('ollama:status', () => getOllamaStatus(db.getSettings()))

  handle('report:export', async ({ importId }) => {
    const id = int(importId, 'import')
    const imp = db.getImport(id)
    if (!imp) throw new UserError('Import not found.')
    const base = basename(imp.filename, extname(imp.filename))
    const win = getWindow()
    const pick = await dialog.showSaveDialog(win, {
      title: 'Export report',
      defaultPath: `Analog report - ${base}.pdf`,
      filters: [
        { name: 'PDF document', extensions: ['pdf'] },
        { name: 'HTML page', extensions: ['html'] }
      ]
    })
    if (pick.canceled || !pick.filePath) return null
    const html = buildReportHtml(db, id)
    if (extname(pick.filePath).toLowerCase() === '.pdf') {
      const printer = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
      try {
        await printer.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
        const pdf = await printer.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
        await writeFile(pick.filePath, pdf)
      } finally {
        printer.destroy()
      }
    } else {
      await writeFile(pick.filePath, html, 'utf8')
    }
    return { path: pick.filePath }
  })

  handle('file:reveal', ({ path }) => {
    if (typeof path === 'string') shell.showItemInFolder(path)
    return true
  })

  // keeps the native frame and menus in step with the theme chosen in the app
  handle('window:theme', ({ dark }) => {
    nativeTheme.themeSource = dark ? 'dark' : 'light'
    if (process.platform !== 'darwin') getWindow()?.setTitleBarOverlay(titleBar(dark))
    return true
  })

  handle('window:is-fullscreen', () => !!getWindow()?.isFullScreen())
}
