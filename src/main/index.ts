import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyData, type Data } from '@shared/types'

const isMac = process.platform === 'darwin'
const dataFile = (): string => join(app.getPath('userData'), 'timedog.json')

const parse = (path: string): Data | null => {
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<Data>
    if (!Array.isArray(raw.tasks) || !Array.isArray(raw.meetings)) return null
    return { version: 1, tasks: raw.tasks, meetings: raw.meetings, running: raw.running ?? null }
  } catch {
    return null
  }
}

let unreadable = false

const load = (): Data => {
  const file = dataFile()
  if (!existsSync(file)) return emptyData()
  const data = parse(file) ?? parse(file + '.bak')
  if (data !== null) return data
  // NOTE: a file that cannot be read is set aside rather than overwritten, so nothing is lost
  unreadable = true
  return emptyData()
}

const save = (data: Data): void => {
  const file = dataFile()
  if (unreadable && existsSync(file)) {
    renameSync(file, `${file}.unreadable-${Date.now()}`)
    unreadable = false
  }
  const tmp = file + '.tmp'
  writeFileSync(tmp, JSON.stringify(data))
  if (existsSync(file)) copyFileSync(file, file + '.bak')
  renameSync(tmp, file)
}

const createWindow = (): void => {
  const win = new BrowserWindow({
    width: 1080,
    height: 740,
    minWidth: 780,
    minHeight: 520,
    show: false,
    title: 'TimeDog',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: isMac ? '#00000000' : '#0b0b0b',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true }
  })
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl !== undefined) void win.loadURL(devUrl)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win === undefined) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  ipcMain.handle('data:load', () => load())
  ipcMain.handle('data:save', (_e, data: Data) => save(data))
  ipcMain.on('data:saveSync', (e, data: Data) => {
    save(data)
    e.returnValue = true
  })
  void app.whenReady().then(() => {
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (!isMac) app.quit()
  })
}
