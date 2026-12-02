# Morty

Electron + React + TypeScript 框架。当前包含固定图标导航栏和内嵌主工作区，导航可切换「概览」和「会话」视图。仅支持桌面端，最小窗口为 1024 × 640。

## 开发

使用 Node.js 22.12+ 与 pnpm；pnpm 版本见 `package.json`。

```sh
pnpm install
pnpm dev
```

首次安装会下载 Electron。开发模式支持 renderer 热更新及主进程、preload 重启。

## 验证

```sh
pnpm check
pnpm build
pnpm start
```

`check` 执行类型、ESLint、Prettier 检查和 Electron 冒烟测试。测试会短暂打开窗口，验证页面、Tailwind 样式、preload 和进程隔离，需要桌面环境。

## 打包

```sh
pnpm build:mac
pnpm build:win
```

产物在 `dist/`：macOS arm64 DMG、Windows x64 NSIS EXE。命令禁止自动发布。内部验收包未签名或公证，系统可能提示未知开发者；跨平台打包后仍需在目标系统验收安装和启动。

Windows 安装包建议在 Windows x64 构建。本机 Apple Silicon 已生成 `dist/win-unpacked/`，但 electron-builder 下载的 Intel 版 `makensis` 无法运行（系统错误 `-86`），尚未生成 NSIS 安装器。

## UI 基础

renderer 使用 Tailwind CSS v4；全局 token、浅深主题和 Geist 字体沿用 morty-agent，字体随应用打包。shadcn/ui 配置使用 Base UI，路径别名为 `@/`。组件在实际使用时通过 CLI 添加：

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

规约入口见 [AGENTS.md](AGENTS.md)，UI 要求见 [DESIGN.md](DESIGN.md)，命令与验证范围见 [项目命令](docs/rules/commands.md)，产品规格见 [交接文档](docs/mvp-handoff.md)。
