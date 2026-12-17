import { contextBridge, ipcRenderer, webUtils } from 'electron'

const call = (channel, arg) => ipcRenderer.invoke(channel, arg)

const subscribe = (channel) => (cb) => {
  const handler = (_event, payload) => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

// Everything the UI may ask the main process for. Each call resolves to
// { ok: true, data } or { ok: false, error }.
contextBridge.exposeInMainWorld('api', {
  importFile: () => call('import:file'),
  importPath: (path) => call('import:path', { path }),
  appInfo: () => call('app:info'),
  importSample: () => call('import:sample'),
  pathForFile: (file) => webUtils.getPathForFile(file),
  listImports: () => call('imports:list'),
  deleteImport: (id) => call('imports:delete', { id }),
  getSummary: (importId) => call('summary:get', { importId }),
  getStats: (importId) => call('stats:get', { importId }),
  getPlaces: (importId) => call('places:get', { importId }),
  getTimeline: (importId, from, to) => call('timeline:get', { importId, from, to }),
  listAlerts: (query) => call('alerts:list', query),
  getAlert: (alertId) => call('alerts:detail', { alertId }),
  getNormal: (alertId) => call('alerts:normal', { alertId }),
  updateAlert: (alertId, patch) => call('alerts:update', { alertId, ...patch }),
  listRejected: (importId, offset = 0) => call('rejected:list', { importId, offset }),
  retryExplain: (alertId) => call('explain:retry', { alertId }),
  startExplain: (importId, regenerate = false) => call('explain:start', { importId, regenerate }),
  ollamaStatus: () => call('ollama:status'),
  exportReport: (importId) => call('report:export', { importId }),
  reveal: (path) => call('file:reveal', { path }),
  setTitleBarTheme: (dark) => call('window:theme', { dark }),
  isFullScreen: () => call('window:is-fullscreen'),
  onFullScreen: subscribe('window:fullscreen'),
  onImportStage: subscribe('import:stage'),
  onExplainProgress: subscribe('explain:progress'),
  onExplainDone: subscribe('explain:done')
})
