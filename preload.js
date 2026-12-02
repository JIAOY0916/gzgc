const { contextBridge, ipcRenderer } = require('electron')

// 故意绕过 contextBridge，直接写给 window —— 用来验证上下文隔离
window.leaked = 'preload 的隔离世界直接写的'

contextBridge.exposeInMainWorld('versions', {
  node: () => process.versions.node,
  chrome: () => process.versions.chrome,
  electron: () => process.versions.electron,
  ping: () => ipcRenderer.invoke('ping')
})

contextBridge.exposeInMainWorld('ipc', {
  // 模式一：单向，页面 -> 主进程，不等回话
  sendNote: (text) => ipcRenderer.send('note', text),
  // 模式三：请主进程主动推一条过来
  askPush: () => ipcRenderer.send('ask-push'),
  // 模式三的另一半：订阅主进程推来的消息
  onPush: (cb) => ipcRenderer.on('push', (_event, msg) => cb(msg)),
  // 桌面通知：交给主进程弹系统级通知
  notify: (title, body) => ipcRenderer.send('notify', { title, body })
})

// MessagePort：主进程牵线后，两个渲染进程直连，之后消息不再经过主进程
const peerCallbacks = []
let peerPort = null

ipcRenderer.on('port', (event) => {
  peerPort = event.ports[0]
  peerPort.onmessage = (e) => {
    for (const cb of peerCallbacks) cb(e.data)
  }
  peerPort.start()
})

contextBridge.exposeInMainWorld('peer', {
  available: () => peerPort !== null,
  send: (msg) => {
    if (peerPort) peerPort.postMessage(msg)
  },
  onMessage: (cb) => {
    peerCallbacks.push(cb)
  }
})

contextBridge.exposeInMainWorld('darkMode', {
  toggle: () => ipcRenderer.invoke('dark-mode:toggle'),
  system: () => ipcRenderer.invoke('dark-mode:system')
})

contextBridge.exposeInMainWorld('diag', {
  mainPid: () => ipcRenderer.invoke('diag:main-pid'),
  sandboxConfig: () => ipcRenderer.invoke('diag:sandbox-config'),
  rendererPid: () => process.pid,
  sandboxed: () => String(process.sandboxed),
  contextIsolated: () => String(process.contextIsolated),
  requireFs: () => {
    try {
      require('node:fs')
      return 'fs 可以加载'
    } catch (e) {
      return 'fs 被拒绝：' + e.message
    }
  },
  leaked: () => String(window.leaked)
})
