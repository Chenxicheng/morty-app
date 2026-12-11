# 用 Codex 调试 Morty 开发窗口

Codex 连接的是正在运行的 Electron 窗口，不是独立 Chrome 标签页。它通过原有 IPC 读取真实数据，不需要增加 Web API 或改动正式版。

## 首次配置

1. 在 Morty 项目目录按 [OpenAI 官方 Codex MCP 文档](https://developers.openai.com/codex/mcp)使用项目级 [`.codex/config.toml`](../.codex/config.toml)。在 Codex 中打开并信任这个项目；已打开的会话在配置变更后新建一轮会话再检查。无需改全局配置。
2. 在可访问 npm 或获准镜像的开发机上，用同一个账号运行一次 `npx --yes chrome-devtools-mcp@1.16.0 --help`，预缓存固定版本及依赖。项目配置默认用 `npx --offline`，不从空缓存安装。在离线机器上先准备该机可用的缓存和 Node.js；Codex 桌面进程也需要能找到 Node.js 和 npx。Windows 如果找不到 npx 启动器，把项目 TOML 的 `command` 改为实际的 `npx.cmd` 路径，并按本机 Codex 的命令启动环境验证。
3. 在项目目录运行 `codex mcp get morty-devtools` 检查有效配置。该命令只确认 Codex 识别了配置，不证明已经连上 Electron。

## 日常使用

1. 运行 [`pnpm dev:codex`](../package.json) 启动开发窗口。普通 `pnpm dev` 和正式版不开调试端口。不要把 9222 转发到局域网；如果该端口已被 Chrome 或其他进程占用，请先解决端口冲突，不要让 MCP 误连别的窗口。
2. 在 Codex 中使用 `morty-devtools` 列出页面、选中 Morty、查看快照和渲染层错误；必要时截图或点击 Overview 的「立即刷新」。报告只保留结论，不贴原始会话数据、路径、会话标识或日志全文。窗口没准备好或 Codex 会话没显示该 MCP 时，不要切到普通 Chrome 代测。
3. 排查底层问题时对比启动终端里的 `Token overview read:` 诊断。无新增日志不等于没有调用 IPC；显示总量不变也可能是因为数据未变。日常检查无需重跑 smoke；改了主进程或 preload 后，要确认正在运行的是新构建而不是旧窗口。关键改动和发布仍按[项目命令的验证流程](rules/commands.md#验证)验收。

MCP 只配置页面查看、点击和控制台等所需工具，不开放任意 JavaScript 执行。调试结束后关闭开发实例。版本和参数以 [Chrome DevTools MCP v1.16.0 文档](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/chrome-devtools-mcp-v1.16.0/docs/configuration.md) 为准。
