# Morty MVP 交接

## 当前状态

- 项目目录为 `~/workspace/morty-app`。交接前已核对，目录为空，尚无 Git 仓库、项目 `AGENTS.md` 或实现。
- 产品范围、技术方向和验收平台已讨论完毕。当前工作停在规格确认。进入实现时先创建项目 `AGENTS.md`，确定目录职责、命名、数据边界和验证命令，再初始化工程。

## 已确认的 MVP

- Morty 是只读的 AIPro 本地会话浏览器。仅支持当前用户的 `~/.aipro/`，会话内容留在本机。
- 概览显示主会话数、输入和输出 token、工具调用数。子 Agent 用量归入所属主会话，推理和缓存 token 在详情展示。首版省略费用，已检查的样本费用字段均为零。
- 会话列表显示标题、工作目录、最近活动和 token 用量，默认按最近活动倒序，支持标题搜索和工作目录筛选。最近活动取最后一条有效事件的时间。先展示索引，后台计算用量，统计未就绪时显示计算中。
- 详情按用户提问分轮。默认显示提问、折叠的步骤摘要和已有回复。步骤按记录顺序展开，包含中间说明、日志内已有的推理文本、工具调用和子 Agent。轮次摘要在折叠时也能看出失败。一次工具调用占一行，展开查看输入、结果或错误。子 Agent 从触发它的工具行展开。
- 阅读体验采用窄列正文、低调的用户气泡、Markdown 回复、按需复制，以及离开即时位置才出现的「跳到最新」。shell 工具用等宽文本显示命令和输出，退出码、耗时等以日志字段为准。渲染采用 shadcn/ui Base UI `Trace` 和 `react-markdown`。assistant-ui 的 Run Activity、Message Pair、Scroll Anchor、Message Actions 和 Terminal Block 是交互参考。
- Electron 主进程监听目录变化，短时间内合并通知，按会话重读，窗口恢复焦点时重新核对。文件通知只触发重读，日志证据决定步骤状态。缺少结束证据时显示未知。同一会话更新后保留展开状态和阅读位置。
- 交付 macOS arm64（Apple Silicon）`.dmg` 和 Windows x64 NSIS `.exe`，用于内部验收。签名和公证留待对外分发。

## AIPro 数据证据

本机检查覆盖 43 条主会话、41 条子 Agent 记录。数字描述样本，解析器应接受其他有效数量和目录结构。

| 来源                                      | 用途                                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `~/.aipro/storage/session/*/*.json`       | 主会话索引。已见 `id`、`title`、`directory`、`time.created`、`time.updated`、`format: jsonl-v2` 和 `version: 1`。索引、事件日志和 transcript 可按 ID 对应。样本共用一个 `projectId`，工作目录用 `directory` 区分。                                      |
| `~/.aipro/sessions/<id>.jsonl`            | Trace 和用量的主要来源。按 `seq` 回放 `message.put`、`part.put`、`message.clear-parts` 等事件，同 ID 保留最新状态。助手消息有 `tokens.input`、`output`、`reasoning` 和 `cache.read/write`，用量按去重后的消息累计。工具状态包含对应的输入、输出或错误。 |
| `~/.aipro/transcripts/<id>.jsonl`         | 可补充活动时间和 `session_end` 证据。`time.updated` 在样本中早于最后 transcript 事件。43 份 transcript 中有 40 份含助手文本，会话事件日志则可还原全部 43 条主会话的助手文本。                                                                           |
| `~/.aipro/sessions/<id>/agents/*/*.jsonl` | 子 Agent 的会话事件。用父会话的 `agent-run.put`、`agent-history.link` 以及 `parentCallId`、`taskId`、`fileId` 做关联。                                                                                                                                  |

主进程读取明确的会话路径，预加载脚本向 renderer 暴露按会话 ID 查询的只读 IPC。用合成匿名 fixture 测试解析和回放。

## 实现与验收

- 主栈是 Electron、TypeScript、Vite、React、shadcn/ui（Base UI）、ReUI、pnpm、ESLint 和 Prettier。
- 推荐补齐 electron-vite、electron-builder、Tailwind CSS v4、TanStack Query、Zod、react-markdown、remark-gfm 和 Vitest。Node.js `fs.watch` 负责监听，TanStack Query 接收变更并刷新相关查询。Zod 放在 JSON/JSONL 数据边界。首版的固定列和筛选可直接用 shadcn Table。列排序、分页、虚拟化和独立路由按实际需要再引入。
- 测试优先覆盖重复更新、清空 parts、半行 JSONL、用量去重与子 Agent 归并，以及中止、失败或缺少结束记录的会话。验收需跑类型检查、lint、格式检查、测试及双端打包。
- 视觉和交互待验证同一会话刷新前后层级、折叠与滚动是否稳定。用最长的真实会话检查渲染和工具输出。Windows 上的 AIPro 目录、真实安装、读取和自动刷新尚未实机验证。需要一台装有 AIPro 的 Windows x64 机器完成验收。
- 完成代码后进行代码审查。提交前询问用户，得到授权后再提交。推送等用户明确要求。

## 参考

- [Magpie 会话轮次与惰性展开](https://github.com/yetone/magpie/blob/v0.1.5125/internal/gui/assets/plugins/sessions/client.js#L1714-L1771)
- [Magpie 子 Agent 树](https://github.com/yetone/magpie/blob/v0.1.5125/internal/gui/assets/plugins/sessions/client.js#L1398-L1455)
- [AllSessions 文件监听与合并](https://github.com/yuluod/AllSessions/blob/main/src-tauri/src/watcher.rs)
- [shadcn/ui Base UI Trace](https://ui.shadcn.com/docs/components/base/trace)
- [ReUI 轮次示例](https://reui.io/components/trace/c-trace-3)及[子 Agent 示例](https://reui.io/components/trace/c-trace-4)
- [assistant-ui Run Activity](https://www.assistant-ui.com/elements/run-activity)及[滚动行为](https://www.assistant-ui.com/elements/scroll-anchor)

## 建议调用的技能（Suggested skills）

- `mattpocock-skills:writing-for-agents` 用于创建项目 `AGENTS.md`。
- `karpathy-guidelines` 和 `ponytail:ponytail` 用于实现与验证。
- `mattpocock-skills:code-review` 用于实现后的规格和规范审查。
- `atomic-commit` 用于获得提交授权后的本地原子化提交。
