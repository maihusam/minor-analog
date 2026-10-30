import { app, BrowserWindow, nativeTheme } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { openDb } from './db.js'
import { registerIpc } from './ipc.js'

let mainWindow = null

function createWindow() {
  const dark = true // the app starts dark; the renderer switches the title bar if the theme changes
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: dark ? '#0f0f0e' : '#f2eee4',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0f0f0e', symbolColor: '#ece8dd', height: 44 },
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => (mainWindow = null))
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return mainWindow
}

// Lets a development run keep its data away from the real app data.
if (process.env.LOGGUARD_USERDATA) app.setPath('userData', process.env.LOGGUARD_USERDATA)

app.whenReady().then(async () => {
  app.setAppUserModelId('com.logguard.app')
  nativeTheme.themeSource = 'dark'

  const db = openDb(join(app.getPath('userData'), 'logguard.db'))
  registerIpc({ db, getWindow: () => mainWindow })
  const win = createWindow()

  if (process.env.LOGGUARD_SHOTS) {
    const { runShots } = await import('./shots.js')
    runShots(win, db).catch((err) => {
      console.error('[shots]', err)
      app.exit(1)
    })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
  app.on('before-quit', () => db.close())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
