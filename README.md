# Morty

Morty 是一款在本地查看 AiPro 用量和会话记录的桌面应用。它只读取用户主目录下的 `.cache/aipro/sessions` 和 `.cache/aipro/storage/session`。Windows 从 `%USERPROFILE%\.cache\aipro` 读取，与应用安装位置无关。

在「会话」列表展开一行，点击「会话详情」即可阅读完整记录。使用 ⌘F 或 Ctrl+F 查找问答、工具名和 Skill 名，点击子任务在右侧查看执行过程。

会话内容只在本机读取，工具参数、输出和代码按原文展示。分享屏幕、截图或复制内容前，请检查其中是否包含敏感信息。

## 开发

按 [package.json](package.json) 指定的 Node.js 和 pnpm 版本运行。

```sh
pnpm install
pnpm dev
```

首次安装需要下载 Electron。单功能开发用 [`pnpm verify --feature sessions` 等定向验证命令](docs/rules/commands.md#分层验证)。用合成数据开发可运行 `pnpm dev:fixture`，其他场景见[开发窗口验收](docs/rules/mcp-testing.md#合成数据)。

## 验证

开发窗口的界面与交互验收见 [MCP 开发窗口验收](docs/rules/mcp-testing.md)。

完整验收在可打开 Electron 窗口的桌面环境运行。

```sh
pnpm check
```

## 打包

```sh
pnpm build:mac
pnpm build:win
```

产物位置和目标架构见[打包配置](electron-builder.yml)。内部验收包可能触发系统的未知开发者提示；跨平台打包后仍需在目标系统验收安装和启动。

Windows 安装包建议在 Windows x64 构建。发布候选在代码检查的同一台 Mac 上生成 DMG。推送版本标签后，[安装包构建流程](.github/workflows/release-build.yml)核验并复用该文件，同时生成 Windows 安装包。通过 `jingdi/aipro-token` 分支将安装包传入已有草稿，公开发布单独执行，见[版本发布](docs/rules/commands.md#版本发布)。

## UI 基础

主题和字体沿用 morty-agent 的设计。按需添加组件，例如：

```sh
pnpm exec shadcn add button
```

会话详情的组件分工、统计口径与交互验收见[设计文档](docs/session-detail-research.md)。

## 来源与范围

依据 [electron-vite 官方脚手架](https://electron-vite.org/guide/)，初始命令为：

```sh
pnpm create @quick-start/electron morty-app --template react-ts
```

保留三进程目录和构建工具，移除演示 IPC、自动更新、示例 UI 与无关系统权限。shadcn CLI 暂不识别 electron-vite，因此按 [官方手动安装](https://ui.shadcn.com/docs/installation/manual) 配置，已用 CLI dry run 验证组件路径，打包依据 [electron-builder CLI](https://www.electron.build/cli)。命令已通过 Context7 核对。

规约入口见 [AGENTS.md](AGENTS.md)，UI 要求见 [DESIGN.md](DESIGN.md)，命令与验证范围见 [项目命令](docs/rules/commands.md)。
