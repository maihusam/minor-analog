import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { runImport, UserError } from './importer.js'
import { explainAlerts, generateExplanation, getOllamaStatus } from './llm.js'
import { buildReportHtml } from './report.js'

const int = (v, name) => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1) throw new UserError(`Invalid ${name}.`)
  return n
}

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
    try {
      const result = await runImport({ db, filePath }, (p) => send('import:stage', p))
      send('import:stage', { stage: 'done' })
      if (db.getSettings().autoExplain)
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

  handle('import:sample', () => {
    // Packaged builds ship the sample in resources/; in development it sits in the project folder.
    const candidates = [
      join(process.resourcesPath || '', 'sample-data', 'logs.csv'),
      join(app.getAppPath(), 'sample-data', 'logs.csv')
    ]
    const found = candidates.find((p) => existsSync(p))
    if (!found) throw new UserError('The sample dataset was not found.')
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
      sort: q.sort === 'time' ? 'time' : 'severity'
    })
  )

  handle('alerts:detail', ({ alertId }) => {
    const found = db.getAlert(int(alertId, 'alert'))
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
  handle('settings:get', () => db.getSettings())
  handle('settings:set', (patch) => db.setSettings(patch))

  handle('report:export', async ({ importId }) => {
    const id = int(importId, 'import')
    const imp = db.getImport(id)
    if (!imp) throw new UserError('Import not found.')
    const base = basename(imp.filename, extname(imp.filename))
    const win = getWindow()
    const pick = await dialog.showSaveDialog(win, {
      title: 'Export report',
      defaultPath: `LogGuard report - ${base}.pdf`,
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

  handle('window:theme', ({ dark }) => {
    const win = getWindow()
    if (win && typeof win.setTitleBarOverlay === 'function') {
      try {
        win.setTitleBarOverlay({
          color: dark ? '#0f0f0e' : '#f2eee4',
          symbolColor: dark ? '#ece8dd' : '#1b1915',
          height: 44
        })
        win.setBackgroundColor(dark ? '#0f0f0e' : '#f2eee4')
      } catch {
        /* not supported on this platform */
      }
    }
    return true
  })
}
