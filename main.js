const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, MessageChannelMain, session, nativeTheme, dialog, Notification } = require('electron/main')
const path = require('node:path')
const { updateElectronApp } = require('update-electron-app')

// Windows 上不设这个，Notification 不会弹出来（或显示成 Electron）
app.setAppUserModelId('com.gzgc.app')

updateElectronApp()

let tray = null
let win1 = null
let win2 = null
let isQuitting = false
let hideNotified = false

const preloadPath = path.join(__dirname, 'preload.js')

// NO_SANDBOX=1 时关掉沙盒，用来对照实验
const sandboxEnabled = process.env.NO_SANDBOX !== '1'

const makeWindow = (query) => {
  const w = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: preloadPath,
      sandbox: sandboxEnabled
    }
  })

  // 安全条目 14：页面自己不能开新窗口
  w.webContents.setWindowOpenHandler(({ url }) => {
    console.log('[main] 阻止开新窗口:', url)
    return { action: 'deny' }
  })

  // 安全条目 13：只允许留在本地页面，跳去别处一律拦下
  w.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      console.log('[main] 阻止导航到:', url)
      event.preventDefault()
    }
  })

  w.loadFile('index.html', { query })
  return w
}

// 安全条目 17：IPC 只接受自己页面的消息
const assertTrusted = (event) => {
  const url = event.senderFrame ? event.senderFrame.url : ''
  if (!url.startsWith('file://')) {
    throw new Error('untrusted sender: ' + url)
  }
}

const createWindows = () => {
  win1 = makeWindow({ peer: '1' })
  win2 = makeWindow({ peer: '2' })

  // 只有主窗口关进托盘，第二个窗口正常关闭
  win1.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      win1.hide()
      // 第一次收进托盘时提醒一次，之后不再打扰
      if (!hideNotified && Notification.isSupported()) {
        new Notification({
          title: 'gzgc',
          body: '已最小化到系统托盘，点托盘图标可恢复'
        }).show()
        hideNotified = true
      }
    }
  })

  // 主进程只负责牵线：创建通道，把两个端口分别发给两个窗口
  const { port1, port2 } = new MessageChannelMain()
  win1.webContents.once('did-finish-load', () => {
    win1.webContents.postMessage('port', null, [port1])
  })
  win2.webContents.once('did-finish-load', () => {
    win2.webContents.postMessage('port', null, [port2])
  })
}

const showWindow = () => {
  if (!win1) return
  win1.show()
  win1.focus()
}

const showAbout = () => {
  dialog.showMessageBox({
    type: 'info',
    title: '关于 gzgc',
    message: 'gzgc v' + app.getVersion(),
    detail: [
      'Electron ' + process.versions.electron,
      'Chromium ' + process.versions.chrome,
      'Node ' + process.versions.node
    ].join('\n')
  })
}

// 应用菜单：替换 Electron 默认的 File/Edit/View/Window
const createMenu = () => {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '显示主窗口', accelerator: 'CmdOrCtrl+Shift+O', click: showWindow },
        { type: 'separator' },
        { label: '退出', role: 'quit' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { label: '开发者工具', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '全屏', role: 'togglefullscreen' }
      ]
    },
    {
      label: '帮助',
      submenu: [{ label: '关于 gzgc', click: showAbout }]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

const createTray = () => {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'))
  tray = new Tray(icon)
  tray.setToolTip('gzgc')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示窗口', click: showWindow },
      { type: 'separator' },
      {
        label: '退出',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('click', showWindow)
}

app.whenReady().then(() => {
  // 安全条目 5：本地应用不需要任何权限，一律拒
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    console.log('[main] 拒绝权限请求:', permission)
    callback(false)
  })

  ipcMain.handle('ping', (event) => {
    assertTrusted(event)
    return 'pong'
  })
  ipcMain.handle('diag:main-pid', (event) => {
    assertTrusted(event)
    return process.pid
  })
  ipcMain.handle('diag:sandbox-config', (event) => {
    assertTrusted(event)
    return sandboxEnabled
  })

  // 暗色模式：切换时改 nativeTheme.themeSource，它会把结果传播给渲染进程的 prefers-color-scheme
  ipcMain.handle('dark-mode:toggle', (event) => {
    assertTrusted(event)
    if (nativeTheme.shouldUseDarkColors) {
      nativeTheme.themeSource = 'light'
    } else {
      nativeTheme.themeSource = 'dark'
    }
    return nativeTheme.shouldUseDarkColors
  })

  ipcMain.handle('dark-mode:system', (event) => {
    assertTrusted(event)
    nativeTheme.themeSource = 'system'
  })

  // 模式一：单向接收页面发来的消息，顺手用 push 回执
  ipcMain.on('note', (event, text) => {
    console.log('[main] 收到 note:', text)
    event.sender.send('push', '主进程回执：' + text)
  })

  // 模式三：页面要求主进程主动推送
  ipcMain.on('ask-push', () => {
    if (win1 && !win1.isDestroyed()) {
      win1.webContents.send('push', '主进程主动推送 ' + new Date().toLocaleTimeString())
    }
  })

  // 桌面通知：页面触发，主进程负责弹系统级通知
  ipcMain.on('notify', (event, payload) => {
    if (!Notification.isSupported()) {
      console.log('[main] 当前系统不支持通知')
      return
    }
    const title = payload && payload.title ? String(payload.title) : 'gzgc'
    const body = payload && payload.body ? String(payload.body) : '这是一条来自主进程的通知'
    new Notification({ title, body }).show()
    console.log('[main] 已发送通知:', title, '/', body)
  })

  createWindows()
  createTray()
  createMenu()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindows()
    } else {
      showWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
