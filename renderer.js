const information = document.getElementById('info')
information.innerText = `本应用正在使用 Chrome (v${versions.chrome()}), Node.js (v${versions.node()}), 和 Electron (v${versions.electron()})`

const logEl = document.getElementById('log')
const log = (msg) => {
  logEl.textContent += msg + '\n'
  console.log('[page]', msg)
}

const func = async () => {
  const response = await window.versions.ping()
  console.log(response) // 打印 'pong'
}

func()

const showDiag = async () => {
  const d = window.diag
  const lines = [
    `主进程 PID           : ${await d.mainPid()}`,
    `渲染进程 PID          : ${d.rendererPid()}`,
    `webPreferences.sandbox : ${await d.sandboxConfig()}`,
    `process.sandboxed    : ${d.sandboxed()}`,
    `上下文隔离 contextIsolation : ${d.contextIsolated()}`,
    `preload 里 require('node:fs') : ${d.requireFs()}`,
    `preload 世界的 window.leaked  : ${d.leaked()}`,
    `renderer 世界的 window.leaked : ${String(window.leaked)}`
  ]
  document.getElementById('diag').textContent = lines.join('\n')
  console.log('[diag]\n' + lines.join('\n'))
}

showDiag()

// ---------- IPC 三种模式 ----------

window.ipc.onPush((msg) => log('push 收到: ' + msg))

document.getElementById('btn-send').addEventListener('click', () => {
  const text = '来自页面的问候 ' + new Date().toLocaleTimeString()
  window.ipc.sendNote(text)
  log('send 已发出（不等待返回值）: ' + text)
})

document.getElementById('btn-invoke').addEventListener('click', async () => {
  const r = await window.versions.ping()
  log('invoke 返回: ' + r)
})

document.getElementById('btn-push').addEventListener('click', () => {
  window.ipc.askPush()
  log('已请求主进程推送')
})

// 安全条目 14：验证页面开新窗口会被主进程拦下
document.getElementById('btn-open').addEventListener('click', () => {
  const w = window.open('https://example.com')
  log('window.open 返回: ' + String(w))
})

setTimeout(() => {
  const w = window.open('https://example.com')
  console.log('[page] 自动试开新窗口，返回:', String(w))
}, 2000)

// ---------- 暗色模式 ----------

const themeEl = document.getElementById('theme-source')
const colorScheme = window.matchMedia('(prefers-color-scheme: dark)')

// 页面实际外观由 CSS 的 prefers-color-scheme 决定，这里只把状态显示出来
colorScheme.addEventListener('change', (e) => {
  console.log('[theme] 外观切换为:', e.matches ? 'dark' : 'light')
  document.getElementById('diag').style.color = e.matches ? '#eee' : '#111'
})

document.getElementById('toggle-dark-mode').addEventListener('click', async () => {
  const isDarkMode = await window.darkMode.toggle()
  themeEl.innerHTML = isDarkMode ? 'Dark' : 'Light'
  log('toggle 返回: ' + (isDarkMode ? 'Dark' : 'Light'))
})

document.getElementById('reset-to-system').addEventListener('click', async () => {
  await window.darkMode.system()
  themeEl.innerHTML = 'System'
  log('已重置为跟随系统')
})

// 启动时自动演示一次切换，验证 nativeTheme → prefers-color-scheme 的传播
setTimeout(async () => {
  const isDark = await window.darkMode.toggle()
  console.log('[theme] 自动演示 toggle →', isDark ? 'Dark' : 'Light')
  setTimeout(async () => {
    await window.darkMode.system()
    console.log('[theme] 自动演示 reset → System')
  }, 1500)
}, 3000)

// 桌面通知：转给主进程弹系统级通知
document.getElementById('btn-notify').addEventListener('click', () => {
  const now = new Date().toLocaleTimeString()
  window.ipc.notify('gzgc 通知', '来自页面的提醒 · ' + now)
  log('已请求发送桌面通知')
})

// ---------- MessagePort：两个窗口直连 ----------

const peerId = new URLSearchParams(location.search).get('peer') || '?'
const inbox = document.getElementById('peerInbox')
document.getElementById('peerLabel').textContent = `我是窗口 ${peerId}`

window.peer.onMessage((msg) => {
  inbox.textContent = '收到: ' + msg + '\n' + inbox.textContent
  console.log(`[peer ${peerId}] 收到: ${msg}`)
})

document.getElementById('btn-peer-send').addEventListener('click', () => {
  const text = `来自窗口 ${peerId} @ ${new Date().toLocaleTimeString()}`
  window.peer.send(text)
  console.log(`[peer ${peerId}] 发送: ${text}`)
})

// 启动时自动打一声招呼，验证通道
setTimeout(() => {
  if (window.peer.available()) {
    const text = `窗口 ${peerId} 上线 @ ${new Date().toLocaleTimeString()}`
    window.peer.send(text)
    console.log(`[peer ${peerId}] 发送: ${text}`)
  } else {
    console.log(`[peer ${peerId}] port 还没到`)
  }
}, 1500)
