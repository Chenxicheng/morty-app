# 项目命令

在项目根目录使用 pnpm。下表对应当前 `package.json` scripts；修改脚本时同步更新本文件。

## 设置与开发

| 目标                     | 命令                               |
| ------------------------ | ---------------------------------- |
| 安装依赖                 | `pnpm install`                     |
| 按锁文件安装             | `pnpm install --frozen-lockfile`   |
| 启动 Electron 开发窗口   | `pnpm dev`                         |
| 预览已构建应用           | `pnpm start`                       |
| 添加已核实标识的 UI 组件 | `pnpm exec shadcn add <component>` |

Node.js 与 pnpm 版本以 `package.json` 为准。安装依赖时，renderer 使用的包放 `devDependencies`，由 Vite 打包；`dependencies` 仅保留主进程或 preload 运行时需要的包。依赖安装脚本的允许项在 `pnpm-workspace.yaml` 维护，只启用项目实际需要的脚本。

## 验证与修复

| 目标                               | 命令                |
| ---------------------------------- | ------------------- |
| 检查格式                           | `pnpm format:check` |
| 检查代码规则                       | `pnpm lint`         |
| 检查类型                           | `pnpm typecheck`    |
| 构建并运行 Electron 冒烟测试       | `pnpm test`         |
| 类型检查及生产构建                 | `pnpm build`        |
| 顺序执行类型、lint、格式与冒烟检查 | `pnpm check`        |
| 格式化项目文件                     | `pnpm format`       |

代码改动按影响运行检查；完整验证为 `pnpm check` 后执行 `pnpm build`。`check` 中的冒烟测试会构建应用并短暂打开窗口，需要桌面环境。改动开发配置时，额外验证 `pnpm dev` 可启动。格式化会写文件，运行后检查 diff，保留无关修改。

纯文档修改检查文档格式、规则一致性、链接和 diff，无需启动 Electron 或重新打包。

renderer 生产构建使用 Oxc 压缩 JavaScript 和 CSS，配置在 `electron.vite.config.ts` 的 `renderer.build.minify`。

## 打包与交付

| 目标                 | 命令                |
| -------------------- | ------------------- |
| 生成当前平台应用目录 | `pnpm build:unpack` |
| macOS arm64 DMG      | `pnpm build:mac`    |
| Windows x64 NSIS EXE | `pnpm build:win`    |

- 产物写入 `dist/`；内部验收暂不签名、公证或自动发布，打包命令保留 `--publish never`。
- 打包改动运行对应平台的命令，核对产物名称、架构、启动和窗口显示；安装与自动刷新需在目标系统实机验收。
- 跨平台工具不可运行时，报告失败阶段并在目标平台完成验证；生成应用目录不等于已生成安装器。当前环境限制见 [README](../../README.md#打包)。
- UI 组件的检索与安装流程见 [UI 组件选用](ui-components.md)，使用项目已安装的 shadcn CLI，不另行下载不同版本执行同一次安装。
