# gzgc

用 Electron 做的第一个桌面应用。

- 800×600 原生窗口，装载本地 `index.html`
- 预加载脚本通过 `contextBridge` 把 Chrome / Node / Electron 版本号送进渲染进程
- 主进程与渲染进程之间用 `ipcMain.handle` / `ipcRenderer.invoke` 做了一次 ping/pong 往返
- 用 Electron Forge 打包，发布到 GitHub Releases 后由 `update-electron-app` 自动更新

## 开发

```bash
npm install
npm run start
```

## 打包

```bash
npm run make
```

产物在 `out/` 下。
