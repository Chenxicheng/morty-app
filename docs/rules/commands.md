# 项目命令

在项目根目录使用 pnpm。运行环境和可用脚本见 [package.json](../../package.json)。

## 依赖

renderer 专用依赖放入 `devDependencies`。`dependencies` 只收录主进程或 preload 的运行时依赖。依赖安装脚本按实际需要授权。

## 分层验证

1. 开发单个功能时运行 `pnpm verify --feature sessions`、`pnpm verify --feature token-overview` 或 `pnpm verify --feature aipro`。即使工作区混有其他任务，也只运行所选功能的测试。类型检查沿用现有 TypeScript 项目边界。
2. 需要按文件缩小范围或改动涉及共享代码时，用 `pnpm verify --plan` 核对[验证计划](../../tests/support/verify-plan.mts)，再运行 `pnpm verify`。范围包含暂存、未暂存、未跟踪、删除和改名。加 `--base <提交>` 包含已提交改动。未识别的文件只做静态检查，核对计划是否覆盖目标功能，缺项用 `--feature` 补查。
3. 修改刷新调度时确认计划包含定时刷新场景。修改 MCP 接入时按[开发窗口验收](mcp-testing.md)确认连接与清理。已通过的场景无需重复执行。

首次失败即停止。按[验收与工具输出](security.md#验收与工具输出)查看失败摘要和本机日志。成功日志自动清理。

## 验证

- 纯文档改动另核对路由与引用。界面改动按提示的选择器补查自动验收未覆盖的视觉和交互。
- 仅综合验收运行 `pnpm verify --full`，覆盖文档、常规代码检查、定时刷新和 MCP。常规 `pnpm check` 与[代码 CI](../../.github/workflows/code.yml) 共用构建和常规窗口检查，CI 另测定时刷新。常规 CI 按[接入文件范围](../../.github/workflows/mcp.yml)检查 MCP，发布候选在同一个 Mac 任务内执行该检查。
- 复跑窗口用 `pnpm test:smoke`，确保构建产物与源码一致。修改开发配置后验证普通入口与隔离入口。

### 测试取舍

- 用临时文件经过真实读取入口。跨报表对账时给出独立期望值，防止共享计算同时出错。
- 关键操作在隔离窗口用鼠标或键盘完成。验证内容、焦点、失败恢复和布局可用性。仅在明确要求具体样式时固定像素、颜色或元素数量。
- 正常流程走真实 IPC。仅对难以稳定触发的异常或会影响用户环境的操作使用替身。普通窗口场景直接触发刷新。隔离冒烟关闭后台节流，避免窗口被遮挡时暂停渲染。验证窗口隐藏与恢复前，先恢复默认节流。

### 只读核对会话记录

已获真实数据授权时可单独运行 `pnpm verify:history`。该命令读取本机 AiPro 会话，按[验收与工具输出](security.md#验收与工具输出)报告会话、轮次、子任务计数与异常类型，不启动窗口。常规验证和 CI 只对合成数据执行这项测试。

## 打包与交付

- 内部验收包保持未签名、未公证，打包过程不得自动发布。
- 修改打包流程后核对产物名称与架构，并在目标系统验证安装、启动和窗口显示。跨平台失败时记录失败阶段，交付以目标平台实际生成的安装器为准。 [打包配置](../../electron-builder.yml) · [已知限制](../../README.md#打包)

### 版本发布

1. 在版本提交标题开头使用 `chore(release):`，将它作为本次分支推送的最后一笔提交。先执行完整验收，再按授权推送。[代码检查](../../.github/workflows/code.yml)在同一台 Mac 上完成检查、定时刷新测试、DMG 打包和 MCP 验收。普通提交和 PR 不生成候选包。
2. 等分支检查通过后，给同一提交推送匹配包版本的 `v<版本>` 标签。[安装包工作流](../../.github/workflows/release-build.yml)只从本仓库同一完整 SHA 的成功分支检查复用候选 DMG。标签检查读取候选包前，保持发布分支指向该提交，分支已推进时按未命中处理。缺少或过期时重新构建。版本、提交、文件名或摘要不符时停止。直接打标签时由同一个 Mac 任务补齐检查和打包。
3. 核对标签构建的双平台安装包，记录标签构建的 run ID。获授权后按版本标签、完整提交 SHA 创建或选择 Release 草稿，记录数字 ID。
4. 在仓库内按下方命令请求[草稿传送](../../.github/workflows/release-transfer.yml)。GitHub 以 `jingdi/aipro-token` 分支触发专用的非生产部署，关闭自动合并。无需改动默认分支、创建临时分支或额外标签。
5. 工作流只向匹配的草稿补传缺件。每传完一个附件，重新核对标签、草稿状态和附件摘要。同名同摘要跳过，不同摘要停止。中断后可用同一组 ID 重跑。核对两个附件后，获明确授权再单独公开并检查下载链接、版本与摘要。

将两处占位符替换为对应的数字 ID。命令需要 GitHub 仓库的部署写入权限。它创建一条传送请求，执行结果见输出的部署记录和 GitHub Actions。

```sh
gh api --method POST 'repos/{owner}/{repo}/deployments' \
  -f ref=jingdi/aipro-token -F auto_merge=false \
  -f environment=morty-release-draft -F production_environment=false \
  -f task=transfer-installers \
  -f 'payload[build_run_id]=<标签构建运行ID>' \
  -f 'payload[draft_id]=<草稿ID>' \
  --jq '{id, ref, sha, statuses_url}'
```
