# Morty

Morty 桌面应用，目前处于框架搭建阶段。

## 开发

按 [package.json](package.json) 指定的 Node.js 和 pnpm 版本运行。

```sh
pnpm install
pnpm dev
```

首次安装需要下载 Electron。用合成数据开发可运行 `pnpm dev:fixture`，其他场景见[开发窗口验收](docs/rules/mcp-testing.md#合成数据)。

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

Windows 安装包建议在 Windows x64 构建。本机 Apple Silicon 已生成 `dist/win-unpacked/`，但 electron-builder 下载的 Intel 版 `makensis` 无法运行（系统错误 `-86`），尚未生成 NSIS 安装器。

## UI 基础

主题和字体沿用 morty-agent 的设计。按需添加组件，例如：

```sh
pnpm exec shadcn add button
```

ReUI、Trace、查询缓存、数据校验和 Markdown 渲染随业务阶段引入。

## 来源与范围

依据 [electron-vite 官方脚手架](https://electron-vite.org/guide/)，初始命令为：

```sh
pnpm create @quick-start/electron morty-app --template react-ts
```

保留三进程目录和构建工具，移除演示 IPC、自动更新、示例 UI 与无关系统权限。shadcn CLI 暂不识别 electron-vite，因此按 [官方手动安装](https://ui.shadcn.com/docs/installation/manual) 配置，已用 CLI dry run 验证组件路径，打包依据 [electron-builder CLI](https://www.electron.build/cli)。命令已通过 Context7 核对。

规约入口见 [AGENTS.md](AGENTS.md)，UI 要求见 [DESIGN.md](DESIGN.md)，命令与验证范围见 [项目命令](docs/rules/commands.md)。
