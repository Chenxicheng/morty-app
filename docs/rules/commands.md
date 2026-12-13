# 项目命令

在项目根目录使用 pnpm。运行环境和可用脚本见 [package.json](../../package.json)。

## 依赖

renderer 专用依赖放入 `devDependencies`。`dependencies` 只收录主进程或 preload 的运行时依赖。依赖安装脚本按实际需要授权。

## 验证

- 纯文档改动运行 `pnpm docs:check`，并核对规约和路由的一致性。
- 开发窗口的界面与交互按 [MCP 开发窗口验收](mcp-testing.md)执行。开发配置改动验证普通入口与隔离入口均可启动。
- 代码改动按影响范围检查。完整验收在桌面环境运行一次 `pnpm check`。它检查源码与测试类型、Lint、格式、单测，构建一次后用同一份产物运行全部 Electron 冒烟测试。
- 定向验证用 `pnpm typecheck:tests`、`pnpm test:unit`。仅重跑已有构建的窗口验收用 `pnpm test:smoke`。修改应用源码后先重新构建。

## 打包与交付

- 内部验收包保持未签名、未公证，打包过程不得自动发布。
- 修改打包流程后核对产物名称与架构，并在目标系统验证安装、启动和窗口显示。跨平台失败时记录失败阶段，交付以目标平台实际生成的安装器为准。 [打包配置](../../electron-builder.yml) · [已知限制](../../README.md#打包)
