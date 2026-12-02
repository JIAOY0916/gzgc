# gzgc

用 Electron 做的第一个桌面应用。

## 功能

- 800×600 原生窗口，装载本地 `index.html`
- 预加载脚本通过 `contextBridge` 把 Chrome / Node / Electron 版本号送进渲染进程
- 三种 IPC 模式演示：`send/on`（单向）、`invoke/handle`（请求-响应）、`webContents.send`（主进程推送）
- 两个窗口通过 `MessageChannelMain` 直连，消息不经过主进程中转
- 关闭窗口收进系统托盘，托盘菜单可唤回或退出
- 暗色模式：`nativeTheme.themeSource` 驱动 `prefers-color-scheme`，可跟随系统或手动切换
- 安全加固：拦截页面导航与新窗口、拒绝权限请求、校验 IPC 发送方、启用 asar 完整性 fuse
- 用 Electron Forge 打包，发布到 GitHub Releases 后由 `update-electron-app` 自动更新

## 开发

```bash
npm install
npm run start
```

## 打包

**不要直接跑 `npm run make`。** 这台机器上打包有两个已知问题，必须走封装好的脚本：

```powershell
cd <项目目录>
powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
```

脚本做了四件 `npm run make` 不做的事：

1. 杀掉残留的 `gzgc.exe`（否则占着 `out` 目录，删除会 EBUSY）
2. 打包失败自动重试（`@electron/packager` 的 rename 竞态，实测五次里三次失败）
3. 打包后把输出目录的完整性标签改成 `Medium`（**不做这步产物双击没反应**，退出码 `0x80000003` 且无日志）
4. 启动冒烟测试，确认窗口真的出现

## 发布

**推荐走 GitHub Actions 云端发布。** 本地到 GitHub 的上行带宽实测只有 30–40 KB/s，148 MB 的安装包要传一个多小时，还容易被超时掐断。云端 runner 走内网，几分钟完事。

1. 改代码，把 `package.json` 的 `version` 改成新版本（如 `1.3.0`）
2. 推源码：

   ```powershell
   $env:GITHUB_TOKEN = '<你的令牌>'
   "C:\Program Files\nodejs\node.exe" .\push-to-github.js
   ```

3. 打开 https://github.com/JIAOY0916/gzgc/actions → 左侧 **Build and Release** → **Run workflow**
4. 等 3–5 分钟，完成后去 https://github.com/JIAOY0916/gzgc/releases 把**草稿**点 Publish

workflow（`.github/workflows/release.yml`）会自动：

- 删除 `.npmrc` 里的国内镜像配置（境外 runner 用它反而慢）
- `npm ci` 装依赖
- `npm run make` 打包，失败自动重试 5 次（`@electron/packager` 的 rename 竞态）
- 读 `package.json` 的 version 建草稿 release，上传 Setup.exe / nupkg / RELEASES

**备用：本地打包上传**（只在网络状况好时用）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
"C:\Program Files\nodejs\node.exe" .\publish-release.js
```

`build.ps1` 多一道 `icacls /setintegritylevel` 修复——那是本机 DSH 沙箱特有的低完整性标签问题，云端 runner 不需要。

## 推源码为什么不用 git

这台机器上的 MinGit 便携版无法写文件（`git init` 报 `Permission denied`），所以改用 GitHub REST API 提交：

```bash
"C:\Program Files\nodejs\node.exe" .\push-to-github.js
```

需要 `GITHUB_TOKEN` 环境变量，权限 `public_repo`。

## 目录

```
build.ps1            一键打包（含重试与完整性修复）
forge.config.js      Forge 配置：maker、publisher、fuses
main.js              主进程：窗口、托盘、IPC、暗色模式、安全策略
preload.js           contextBridge 暴露的 API
renderer.js          页面逻辑
index.html           页面结构
styles.css           暗色模式样式
icon.png             托盘图标
push-to-github.js    用 API 推源码
publish-release.js    用 API 发 Release
```

## 版本历史

- `v1.1.0` — 托盘、双窗口消息端口、三种 IPC、暗色模式、安全加固
- `v1.0.0` — 第一个可运行的窗口版本
