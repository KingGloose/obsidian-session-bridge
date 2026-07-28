# Session Bridge

**English** | [中文](#session-bridge-中文)

Bring your logged-in browser sessions into Obsidian's **Web Viewer**.

Obsidian's built-in Web Viewer opens links in-app, but it has its own isolated
cookie jar — so you're logged out of everything, even sites you're already
signed into in Chrome or Edge. Session Bridge reads cookies from a local
Chromium-based browser and injects them into the Web Viewer session, on demand,
so pages open already authenticated.

> Desktop only (macOS and Windows). Reads data locally. Sends nothing anywhere.

## How it works

1. Pick a source browser and (optionally) a domain blacklist.
2. On **Sync**, the plugin copies the browser's cookie database to a temp file,
   decrypts the cookie values using the OS-provided key, and writes them into
   the Web Viewer's Electron session via the official `cookies.set` API.
3. Reopen a Web Viewer tab — the site is now logged in.

Everything runs locally. No network requests, no third-party runtime
dependencies.

### Platform support

| Platform | Support | Method |
| --- | --- | --- |
| macOS | ✅ | Keychain (`Safe Storage`) → PBKDF2 → AES-128-CBC |
| Windows | ✅ (v10 cookies) | `Local State` key → DPAPI (via PowerShell) → AES-256-GCM |
| Windows | ⚠️ (v20 cookies) | Not supported — see below |
| Linux | ❌ | Not supported yet |

**Windows App-Bound Encryption (v20):** cookies written by Chrome 127+ on
Windows are encrypted with a key held by a SYSTEM-level service and cannot be
read by an ordinary process without privilege escalation. Session Bridge skips
these cookies rather than shipping a fragile bypass. Older (v10) cookies still
work.

### Supported browsers

Google Chrome, Microsoft Edge, Brave, Arc — any Chromium-based browser using the
standard cookie encryption scheme.

## Installation

### From GitHub Releases (manual install)

Until it's in the community plugin store, install manually:

1. Go to the [Releases page](https://github.com/KingGloose/obsidian-session-bridge/releases)
   and download `main.js`, `manifest.json`, and `styles.css` from the latest
   release.
2. In your vault, create the folder
   `<your-vault>/.obsidian/plugins/session-bridge/`.
3. Copy the three files into that folder.
4. Restart Obsidian (or reload), go to **Settings → Community plugins**, and
   enable **Session Bridge**. If community plugins are off, turn them on first
   (this does not require browsing the store).

### Using BRAT (auto-updates)

If you use the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin:

1. Install and enable BRAT from the community store.
2. BRAT → **Add a beta plugin** → enter
   `KingGloose/obsidian-session-bridge`.
3. BRAT installs it and keeps it updated from GitHub releases.

## Usage

1. Open **Settings → Session Bridge**.
2. Choose your source browser and profile (usually `Default`).
3. Optionally add domains to the **blacklist** (one per line, e.g. `.bank.com`)
   to exclude them.
4. Click **Sync now**, or run the command **Sync login state from browser**.
   - The first run triggers an OS permission prompt (Keychain on macOS).
5. Open a Web Viewer tab and visit the site.

The interface language can be switched (Auto / English / 中文) in settings.
Persistent cookies survive Obsidian restarts, so you normally sync once per site.

## Security & privacy

- **The Web Viewer cookie store is unencrypted on disk.** Any program that can
  read your home directory can read these sessions. This is a property of
  Obsidian's Web Viewer, not this plugin.
- **Use the blacklist** to exclude sensitive sites (banking, payment, work SSO).
- **Nothing leaves your machine.** No network requests, no runtime dependencies.
- **Some sites won't work.** Accounts with device binding (e.g. Google, and
  increasingly others via Device Bound Session Credentials) validate more than
  the cookie, so a copied session is rejected. This is expected.
- Cookie values are handled in memory during sync and are not logged.

## Development

```bash
npm install
npm run dev       # watch mode: rebuilds main.js on save
npm run build     # type-check + production bundle
npm run lint      # official obsidianmd lint rules
```

Recommended: symlink this folder into a vault's
`.obsidian/plugins/session-bridge`, and install the
[Hot Reload](https://github.com/pjeby/hot-reload) plugin so changes reload
automatically.

### Releasing

```bash
npm run release -- 0.2.0
npm run release -- 0.2.0 "feat: add Brave support"
```

This bumps `manifest.json` / `versions.json` / `package.json`, commits, creates
a git tag named after the version (no `v` prefix, per Obsidian convention), and
pushes both the branch and the tag. Pushing the tag triggers a GitHub Action
that builds the plugin and drafts a GitHub release with `main.js`,
`manifest.json`, and `styles.css` attached for others to download.

## License

[MIT](LICENSE)

---

# Session Bridge (中文)

[English](#session-bridge) | **中文**

把你在本机浏览器里已登录的会话,带进 Obsidian 的 **Web Viewer**。

Obsidian 内置的 Web Viewer 会在应用内打开链接,但它有自己独立的 cookie 空间——
所以哪怕你在 Chrome / Edge 里已经登录,在 Web Viewer 里还是未登录状态。Session
Bridge 从本机 Chromium 系浏览器读取 cookie,按需注入 Web Viewer 的 session,
让页面打开即带登录态。

> 仅桌面端(macOS 与 Windows)。所有数据本地处理,不向任何地方发送。

## 工作原理

1. 选择源浏览器,(可选)设置域名黑名单。
2. 点击**同步**时,插件把浏览器的 cookie 数据库复制到临时文件,用操作系统提供的
   密钥解密 cookie 值,再通过官方 `cookies.set` API 写入 Web Viewer 的 Electron
   session。
3. 重新打开 Web Viewer 标签——站点已登录。

全程本地运行,无网络请求,无第三方运行时依赖。

### 平台支持

| 平台 | 支持 | 方式 |
| --- | --- | --- |
| macOS | ✅ | Keychain(`Safe Storage`)→ PBKDF2 → AES-128-CBC |
| Windows | ✅(v10 cookie) | `Local State` 密钥 → DPAPI(经 PowerShell)→ AES-256-GCM |
| Windows | ⚠️(v20 cookie) | 不支持,见下 |
| Linux | ❌ | 暂不支持 |

**Windows 的 App-Bound Encryption(v20)**:Chrome 127+ 在 Windows 上写的 cookie
用一个 SYSTEM 级服务持有的密钥加密,普通进程不提权无法读取。Session Bridge 选择
跳过这类 cookie,而不是塞一个脆弱的绕过方案。旧的 v10 cookie 仍然可用。

### 支持的浏览器

Google Chrome、Microsoft Edge、Brave、Arc——任何使用标准 cookie 加密方案的
Chromium 系浏览器。

## 安装

### 从 GitHub Releases 手动安装

在进入社区插件商店之前,手动安装:

1. 打开 [Releases 页面](https://github.com/KingGloose/obsidian-session-bridge/releases),
   从最新 release 下载 `main.js`、`manifest.json`、`styles.css`。
2. 在你的库里创建文件夹
   `<你的库>/.obsidian/plugins/session-bridge/`。
3. 把这三个文件复制进去。
4. 重启 Obsidian(或重载),打开**设置 → 第三方插件**,启用 **Session Bridge**。
   如果第三方插件是关闭的,先打开它(这一步不需要浏览商店)。

### 使用 BRAT(自动更新)

如果你用 [BRAT](https://github.com/TfTHacker/obsidian42-brat) 插件:

1. 从社区商店安装并启用 BRAT。
2. BRAT → **Add a beta plugin** → 输入
   `KingGloose/obsidian-session-bridge`。
3. BRAT 会安装它,并从 GitHub release 保持自动更新。

## 使用

1. 打开**设置 → Session Bridge**。
2. 选择源浏览器和 profile(通常是 `Default`)。
3. 可选:把域名加入**黑名单**(每行一个,如 `.bank.com`)以排除它们。
4. 点击**立即同步**,或运行命令**从浏览器同步登录态**。
   - 首次运行会弹出系统授权(macOS 是 Keychain)。
5. 打开 Web Viewer 标签访问站点。

界面语言可在设置里切换(自动 / English / 中文)。持久 cookie 会在 Obsidian 重启后
保留,所以通常每个站点只需同步一次。

## 安全与隐私

- **Web Viewer 的 cookie 库在磁盘上是明文的。** 任何能读你 home 目录的程序都能读到
  这些登录态。这是 Obsidian Web Viewer 的特性,不是本插件造成的。
- **用黑名单**排除敏感站点(银行、支付、工作 SSO 等)。
- **数据不离开本机。** 无网络请求,无运行时依赖。
- **部分站点无法登录。** 有设备绑定的账号(如 Google,以及越来越多通过 Device Bound
  Session Credentials 的站点)校验的不只是 cookie,所以搬过去的会话会被拒绝。这是
  预期行为。
- 同步过程中 cookie 值只在内存里处理,不写日志。

## 开发

```bash
npm install
npm run dev       # watch 模式:存盘自动重新构建 main.js
npm run build     # 类型检查 + 生产构建
npm run lint      # 官方 obsidianmd lint 规则
```

推荐:把本目录软链到某个库的 `.obsidian/plugins/session-bridge`,再装
[Hot Reload](https://github.com/pjeby/hot-reload) 插件,改动即自动重载。

### 发版

```bash
npm run release -- 0.2.0
npm run release -- 0.2.0 "feat: 支持 Brave"
```

这会更新 `manifest.json` / `versions.json` / `package.json`,提交,打一个以版本号
命名的 git tag(不带 `v` 前缀,符合 Obsidian 规范),并推送分支和 tag。推送 tag 会
触发 GitHub Action 自动构建,并创建一个带 `main.js`、`manifest.json`、`styles.css`
附件的 release 草稿,供其他人下载。

## 许可

[MIT](LICENSE)
