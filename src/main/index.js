import { app, BrowserWindow, nativeTheme } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { openDb } from './db.js'
import { registerIpc, titleBar } from './ipc.js'

let mainWindow = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' || titleBar(false),
    backgroundColor: '#f5f5f3',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => (mainWindow = null))
  // the page cannot tell by itself that F11 was pressed
  const tellFullScreen = (on) => mainWindow?.webContents.send('window:fullscreen', on)
  mainWindow.on('enter-full-screen', () => tellFullScreen(true))
  mainWindow.on('leave-full-screen', () => tellFullScreen(false))
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    // screenshots are taken straight away, so they skip the opening
    const query = process.env.ANALOG_SHOTS ? { still: '1' } : {}
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }
  return mainWindow
}

// Lets a development run keep its data away from the real app data.
if (process.env.ANALOG_USERDATA) app.setPath('userData', process.env.ANALOG_USERDATA)

app.whenReady().then(async () => {
  app.setAppUserModelId('com.analog.app')
  nativeTheme.themeSource = 'light'

  const db = openDb(join(app.getPath('userData'), 'analog.db'))
  registerIpc({ db, getWindow: () => mainWindow })
  const win = createWindow()

  if (process.env.ANALOG_SHOTS) {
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
