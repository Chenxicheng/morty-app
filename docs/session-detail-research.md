# 会话详情设计调研

## 需求边界

在每条会话的展开区增加「会话详情」。点击后在当前窗口进入独立页面，顶栏显示 `会话-<session-id>`。主页面可阅读该会话的全部对话，点击子 Agent 可在抽屉中查看其信息。[会话与子任务的含义](../GLOSSARY.md#会话与时间)

采用 ChatGPT 桌面端的对话布局。用户消息靠右，助理回复靠左。首版只读，展示完整历史，不提供消息输入框、重新执行或审批操作。

[查看会话详情 UI 组件对照表](#会话详情-ui-组件对照表) · [查看验收示例](#验收示例) · [高亮与视觉审阅](#代码高亮与会话视觉审阅)

## 目录与步骤展示复核

2026-12-15 在 macOS 上只读核对了 `~/.cache/aipro/`。以下为已确认的目标与核查依据。

### 数据位置

- 新目录的 `sessions/` 有 75 份主会话和 55 份子任务记录，`storage/session/` 有 75 份元数据。旧目录 `~/.config/aipro/` 在本机不存在。两个子目录需要使用同一个数据根目录。
- [主进程](../src/features/usage/main/register-usage.ts)从 [Electron 用户主目录](https://www.electronjs.org/docs/latest/api/app#appgetpathname)下的 `.cache/aipro` 读取。macOS 与 Windows 均只读新目录。缺失时提示路径，不合并、回退或迁移旧记录。Windows 预期根目录为 `%USERPROFILE%\.cache\aipro`，与 [NSIS 安装位置](../electron-builder.yml)无关。尚未实机核实 Windows 版 AiPro 的写入位置。
- 目录调整还涉及[缺失提示](../src/features/usage/renderer/use-usage.ts)、[只读核对命令](../tests/support/audit-history.mts)、[合成数据](../tests/support/fixtures.mts)和覆盖这些路径的测试。核对时分别检查主记录与元数据能否读取，避免仅凭会话数量判断成功。

### 思考与工具输出

按片段 ID 更新并处理清除事件后，得到 2,038 段含正文的 `reasoning` 记录。主会话 1,128 段，子任务 910 段。1,901 条消息同时包含思考和工具调用。[历史读取器](../src/providers/aipro/history.ts)按原顺序区分文本、工具和思考片段。[步骤展示](../src/features/sessions/renderer/steps.tsx)中的进度文字来自助理消息，无法代替思考记录。

样本中 756 段思考的起止差小于 1 秒，其中 3 段为零。单段文本最长 84,810 个字符。3,237 份字符串输出中，2,117 份超过 [6 行或 600 字符](../src/features/sessions/main/display.ts)的首批传输范围。按换行符 LF 计，642 份超过 100 行，56 份包含超过 2,000 字符的单行。

| 场景 | 候选组件 | 取舍与待验收项 |
| --- | --- | --- |
| 逐段思考 | [ReUI Trace](https://reui.io/components/trace) 与现有 [shadcn TraceCollapsible](../src/renderer/src/components/ui/trace.tsx)，配 [Brain](https://lucide.dev/icons/brain) | 沿用工具步骤的缩进、键盘操作和展开箭头。保留记录顺序，避免同轮多次模型调用合在一处。 |
| 思考展开体验 | [assistant-ui Reasoning](https://www.assistant-ui.com/elements/reasoning) | 参考独立折叠的阅读方式。静态历史已有自己的消息顺序与刷新机制，引入流式消息运行时会增加维护成本。 |
| 工具、Bash、MCP 与 Skill 的原文 | 现有 [shadcn CodeBlockContent](../src/renderer/src/components/ui/code-block.tsx) | 已支持键盘焦点、等宽文本和双轴溢出。只给内容区设置最大高度，短输出自然收缩，长行保留缩进，保留外层工具名和状态。 |
| 自定义双轴滚动条 | [ReUI Scroll Area](https://reui.io/components/scroll-area) 与 [shadcn Base UI Scroll Area](https://ui.shadcn.com/docs/components/base/scroll-area) | 需要跨系统统一滚动条外观时可选。需单独配置横向滚动条，并让单层视口负责滚动，避免与代码块争抢滚轮。 |

对照用户提供的 ChatGPT App 截图，所有工具采用同一套展开结构。参考 assistant-ui [Tool Call](https://www.assistant-ui.com/elements/tool-call) 的标题、主要参数、请求与结果布局，以及 [Terminal Block](https://www.assistant-ui.com/elements/terminal-block) 的命令和退出码。其 [Tool Fallback](https://www.assistant-ui.com/elements/tool-fallback) 面向 Thread，直接引入会多一套消息适配。采用 shadcn AI Elements [Terminal](https://ui.shadcn.com/docs/ai-elements/base/terminal) 和 [Reasoning](https://ui.shadcn.com/docs/ai-elements/base/reasoning) 的组合方式，沿用现有组件、独立折叠、原文复制和焦点管理。

978 次 Bash 调用都有命令和退出码。其中 33 次记录为 completed，但退出码非零。工具状态与命令退出码分别呈现，缺失时不推断。只重放本地记录，不执行命令或跟随记录里的外部路径。

用合成记录检查主窗口与子任务抽屉。覆盖混合步骤顺序、仅有思考、已清除片段、超长单行、长日志、短输出、键盘滚动和刷新时的阅读位置。

## 已确认的阅读与返回行为

- 列表按时段筛选，详情按会话读取。今天打开昨天开始的会话，仍能读到昨天的提问。列表的时段用量不作为整段会话的总量。
- 右侧用户消息保留原文、换行和缩进。用户输入的 Markdown 标记、HTML 标签和代码围栏按字面显示。左侧助理回复渲染 Markdown。
- 每轮默认展示用户提问与最终回复。长度截断后的内部续接并入上一轮，按原顺序保留步骤，不新增用户提问。
- 每轮助理回复开头常显用户提问时间、主 Agent 最后使用的模型和[本轮 Token](../GLOSSARY.md#token-与分布)。有子任务时标注「含子任务」，子任务入口另列其模型和用量。
- 详情沿用列表的缓存偏好，按完整会话判断能否估算。若无法按所选偏好排除缓存，整份会话统一按原始记录显示，并提示原因。
- 收起步骤时优先列出 Skill 名，同名工具合并计数。所有名称可见，空间不足时换行。失败信息和子任务入口保持可见。
- 展开步骤后按执行顺序显示每次工具和 Skill 调用。图标与名称一起显示，执行内容和原始输出跟随各自的调用。保留进度、错误与文件变更。主会话和子任务按原顺序显示[思考片段](../GLOSSARY.md#回复与调用)，默认逐段折叠。
- 展开步骤后每次工具调用可单独收起。长输出进入视口时按需读取，无需再次点击。输入、输出与错误保留原始行，超宽横滚、超高竖滚，每块最多约 10 行。竖向滚动条贴内容区右缘，复制按钮固定在滚动条左侧。问答与文件 Diff 沿用原布局。
- 文件变更默认单栏，宽屏允许切换为左右并排。子任务抽屉始终单栏。
- 同一子 Agent 执行两项任务时，点击其中一项，右侧抽屉仅展示该次任务的指令、过程和结果。
- 用户在第 3 页展开一条会话，进入详情后打开子任务。按 Esc 关闭抽屉，焦点和阅读位置回到该任务。再点顶栏左箭头回到第 3 页，保留时段、搜索、滚动和展开行，焦点回到「会话详情」。

### 阅读位置、刷新和查找

- 从早到晚排列。首次打开时将最后一轮的提问对齐可视区顶部。内容不足时不额外填充空白，向上可读此前的问答。
- 在同一窗口内切到「概览」再回「会话」，恢复原详情、阅读位置和已展开步骤。若主动更换了时段，详情仍显示完整历史，返回列表时保留搜索词并从新时段的第一页开始。
- 沿用[现有刷新周期](../src/features/usage/renderer/use-usage.ts)。停在末尾时跟随更新，回看时保持原位并提供「查看最新」。打开子任务时主会话保持原位，抽屉独立滚动。关闭自动刷新后可手动刷新。
- 用 ⌘F 或 Ctrl+F 查找当前对话的问答、工具名与 Skill 名。打开抽屉后只查当前子任务，不改变[列表搜索条件](../src/features/sessions/main/report.ts)。Esc 优先退出查找，再关闭抽屉。

### 验收示例

| 场景 | 预期结果 |
| --- | --- |
| 用户在 14:32 提问，主 Agent 最后用模型 A，主步骤共用 8,640 Token。模型 B 执行子任务，用了 4,200 Token | 主回复开头显示「14:32 · 模型 A · 本轮 12,840 Token（含子任务）」。子任务入口显示「模型 B · 4,200 Token」。主模型不随子任务完成时间改变 |
| 列表选「今天」和「不含缓存（估算）」，会话昨天的某条回复有缓存写入 | 列表仍按所选时段判断。详情所有轮次和抽屉统一按原始记录统计并提示，不能只切换昨天那一轮 |
| 工具返回 7 行、100 行、超长单行 | 7 行直接读完，100 行原位竖滚，超长单行横滚。复制取得整份原文。输出加载不改变查找范围 |
| 一轮先后读取两个文件，再调用 Skill | 收起时按名称汇总，展开时两次读取各自显示输入和输出，Skill 有独立图标、名称和输出。调用失败时原位显示错误 |

## 会话详情 UI 组件对照表

按界面区域查找组件。主会话和子任务共用消息、步骤与代码组件。「复用」指项目已有实现，「引入」指本次新增的组件或依赖。工具和 Skill 采用项目已有的静态 Lucide 图标，配合文字说明动作和状态。

| 区域 | 界面位置或操作 | 组件与来源 | 为什么采用 |
| --- | --- | --- | --- |
| 会话列表 | 展开一条 Session | 复用 [ReUI Frame、FramePanel](../src/renderer/src/components/ui/reui/frame.tsx) 和 [Collapsible](../src/renderer/src/components/ui/collapsible.tsx) | 保持列表的行高与展开方式，用户仍能先比较用量，再决定是否读正文。 |
| 会话列表 | 展开区的「会话详情」 | 在 [SessionItem](../src/features/sessions/renderer/session-row.tsx) 的 `CollapsibleContent` 内复用 [Button](../src/renderer/src/components/ui/button.tsx) | 标题旁的独立按钮把跳转和整行展开分开。统计明细仍在加载时也能进入详情。 |
| 导航 | 侧栏「会话」选中态 | 复用 [SidebarMenuButton、SidebarInset](../src/renderer/src/App.tsx) | 详情属于「会话」，无需增加一级菜单。切回时可恢复原页面和阅读位置。 |
| 顶栏 | `会话-<session-id>` | 复用 [BreadcrumbPage](../src/renderer/src/components/ui/breadcrumb.tsx) 和 [Tooltip](../src/renderer/src/components/ui/tooltip.tsx) | 与现有窗口标题对齐。ID 过长时仅截断显示，悬停或键盘聚焦可读完整值。 |
| 顶栏 | 左箭头返回列表 | 复用 `Button`、`Tooltip`，配 `ArrowLeft` | 固定入口在长对话中始终可达。按钮避开窗口拖动区，返回后焦点落回源行的「会话详情」。 |
| 对话区 | 主会话滚动与首次定位 | 引入 shadcn [MessageScrollerProvider、MessageScroller、MessageScrollerViewport、MessageScrollerContent](https://ui.shadcn.com/docs/components/base/message-scroller) | 让对话拥有独立滚动区。首次定位最后一次提问，向上加载历史时保留当前位置。[ReUI 初始位置](https://reui.io/r/base-nova/c-message-scroller-4.json) · [前插历史](https://reui.io/r/base-nova/c-message-scroller-5.json) |
| 对话区 | 每轮定位与查找跳转 | 引入 `MessageScrollerItem`，参考 [ReUI 按轮跳转](https://reui.io/r/base-nova/c-message-scroller-6.json) | 用稳定消息 ID 定位，以用户提问作为轮次锚点。展开步骤改变高度后仍能找到原消息。未加载的目标需先读取。 |
| 每轮消息 | 右侧用户提问 | 引入 shadcn [Message、MessageContent](https://ui.shadcn.com/docs/components/base/message) 和 [Bubble、BubbleContent](https://ui.shadcn.com/docs/components/base/bubble)，用 `end`、`muted` | 右侧浅底气泡区分提问者，正文保留原文、缩进、换行和代码围栏，便于核对提示词。 |
| 每轮消息 | 左侧助理回复 | 同一套 `Message` 与 `Bubble`，用 `start`、`ghost`，参考 [ReUI 消息示例](https://reui.io/r/base-nova/c-message-4.json) | 去掉助理气泡底色，让长文、表格和代码共用一条左边线。角色通过可访问名称保留。 |
| 每轮消息 | 提问时间、主模型、本轮 Token | 引入 `MessageHeader`，组合原生 `time` 和[现有数字格式](../src/features/usage/renderer/format.ts) | 三项在助理回复开头常显，收起步骤后仍可比较。标注「含子任务」可避免把子任务用量再加一次。 |
| 每轮消息 | 无法按偏好排除缓存 | 复用[缓存偏好](../src/features/usage/renderer/use-usage.ts)，在详情顶部用 `role="status"` 文本提示 | 整份会话统一回退时只解释一次，用户能理解列表和详情数字不同的原因。 |
| 助理正文 | 标题、列表、引用、行内代码 | 引入 [react-markdown](https://github.com/remarkjs/react-markdown)，复用 [remark-gfm](https://github.com/remarkjs/remark-gfm) | 直接渲染已保存的文本，保留截断标记，无需接入发送和流式生成。详见 [Markdown 对照](#同一份静态回复的对照)。 |
| 助理正文 | Markdown 表格 | `remark-gfm` 和原生 `table`，外层局部横向滚动 | 保留表头与行列关系。宽表在自身区域滚动，主会话和窄抽屉都能保持阅读宽度。 |
| 助理正文 | HTML、链接和图片引用 | 用 `react-markdown` 的 `components` 映射链接和图片，HTML 按文本转义 | 保留示例标签、地址与图片说明，避免打开本地路径或发出外部请求。[输出约束](rules/security.md#输出与诊断) |
| 助理正文 | 围栏代码与示例 diff | 引入 shadcn [CodeBlock、CodeBlockHeader、CodeBlockContent](https://ui.shadcn.com/docs/components/base/code-block) | 配合 Shiki 按需高亮。保留语言标签、横向滚动和复制原文的入口。回复中的 diff 示例不会被误认成已应用的文件修改。 |
| 执行步骤 | 收起时的名称、次数和失败提示 | 引入 shadcn [Trace、TraceCollapsible、TraceCollapsibleTrigger](https://ui.shadcn.com/docs/components/base/trace)，复用 `Collapsible` | 单轮最多出现 94 次调用。Skill 名优先、同名工具计数，名称换行且不截断，失败保持可见。 |
| 执行步骤 | 展开后的逐次调用 | 引入 `TraceCollapsibleContent`、`TraceLine`、`TraceTitle` 和 `TraceDescription`，参考 [ReUI 执行步骤](https://reui.io/r/base-nova/c-trace-1.json) | 按原顺序把动作与结果放在一起。两次 Read 即使收起时合并，展开后也能分别核对输入和输出。 |
| 执行步骤 | Skill 图标和名称 | `TraceIcon` 配 `Sparkles`，`TraceTitle` 显示 Skill 名 | 从工具列表中快速识别 Skill。名称来自明确的调用记录，单纯提到某个 Skill 不会生成调用行。 |
| 执行步骤 | 工具图标和名称 | `TraceIcon` 配 Lucide 图标。读取用 `FileText`，搜索用 `Search`，命令用 `Terminal`，编辑用 `FilePen`，写入用 `FilePlus`，MCP 用 `Plug` 配完整原名，其他工具用 `Wrench` | 相同动作保持一致的视觉线索。工具名仍可直接阅读和查找，缺少名称时显示「工具调用（名称未记录）」。 |
| 执行步骤 | 思考 | `TraceCollapsible`、`Brain` 和时长 | 逐段展开记录原文，保留换行。进度仍用独立段落展示。 |
| 执行步骤 | 所有工具调用 | `TraceCollapsible`、`CodeBlockContent` 和 `CodeBlockCopyButton` | 标题保留图标、名称或命令状态和参数摘要。面板内的输入与结果可独立滚动、复制。Shell 单列有记录的退出码。 |
| 执行步骤 | 失败、取消或缺少结果 | `TraceLine` 的错误样式配 `CircleAlert` 和状态文字，取消与缺失用文字区分 | 用户可以定位出错步骤。工具失败后整轮仍可能正常完成，缺少结束记录也不等于仍在运行。 |
| 文件变更 | 成功编辑或写入的补丁 | 引入 assistant-ui [DiffViewer](https://www.assistant-ui.com/design/components/diff-viewer)，展示文件名、增删数、行号与区段 | 支持查看实际变化。核查的 276 份成功补丁全部匹配，跨区段要保留分隔。[解析对照](#文件变更) |
| 文件变更 | 单栏与左右并排切换 | 复用 [ButtonGroup](../src/renderer/src/components/ui/button-group.tsx) 和 `Button`，控制 `DiffViewer` 的 `viewMode` | 两个互斥选项并排展示，当前模式明确。主页面默认单栏，宽屏可切换，抽屉只用单栏。 |
| 文件变更 | 未应用或无法解析的补丁 | 状态文字配只读 `CodeBlock` | 失败操作也可能带补丁。标出「未应用」可避免误算成功变更，解析失败仍能核对原文。 |
| 子任务 | 主会话中的独立入口 | 复用 `SheetTrigger` 和 `Button`，配 `GitFork`、任务名、模型和 Token，参考 [ReUI 并行子任务](https://reui.io/r/base-nova/c-trace-4.json) | 入口始终在折叠步骤外。同一 Agent 执行多次时，每个按钮只打开对应的那一次任务。 |
| 子任务 | 右侧抽屉与关闭 | 复用 [Sheet、SheetContent、SheetHeader、SheetTitle、SheetClose](../src/renderer/src/components/ui/sheet.tsx) | 抽屉提供独立阅读空间，保留主会话上下文。关闭后焦点回到触发按钮，主页面不滚动。 |
| 子任务 | 指令、执行过程、结果 | 抽屉内独立使用 `MessageScrollerProvider`，共用 `Message`、`Trace`、Markdown 和单栏 `DiffViewer` | 主、子对话使用相同的阅读方式，滚动和查找范围彼此独立。 |
| 对话查找 | ⌘F 或 Ctrl+F | 复用 [Input](../src/renderer/src/components/ui/input.tsx) 的搜索类型与 `Button` | 仅在查找时显示搜索框，范围限当前对话的问答、工具名和 Skill 名。Esc 先退出查找，保留抽屉和列表条件。 |
| 对话查找 | 匹配位置与上下项 | CSS Custom Highlight、`role="status"` 计数和 `ButtonGroup` | 保留 Markdown 结构，高亮命中项并显示当前位置，用户能逐项跳转和识别无匹配状态。 |
| 刷新 | 自动检查与手动刷新 | 复用[刷新周期](../src/features/usage/renderer/use-usage.ts)和 [RefreshButton](../src/renderer/src/components/business/refresh-button.tsx) | 延续列表的刷新偏好和忙碌反馈。详情单独检查正文变化，避免漏掉用量未变化的更新。 |
| 刷新 | 回看时的「查看最新」 | `MessageScroller` 配文字 `Button` | 停在末尾时跟随新增内容。回看旧消息时由用户决定何时跳转，保留阅读位置。 |
| 读取状态 | 首次打开会话或子任务 | 复用 [Skeleton](../src/renderer/src/components/ui/skeleton.tsx) | 按用户气泡、助理信息和回复正文的轮廓占位。列表统计、长输出等局部读取只在对应位置显示骨架。后续刷新保留当前内容。 |
| 读取状态 | 无正文、读取失败或记录已移除 | 就地状态文字，读取失败时复用 `Button` 提供「重试」 | 说明当前能做的操作。无正文时保留返回入口，记录移除后保留仍有效的列表条件。 |

组件沿用项目的 [Base UI 配置](../components.json)。[对话滚动组件](../src/renderer/src/components/ui/message-scroller.tsx)使用 `@shadcn/react`。[DiffViewer](../src/renderer/src/components/ui/diff-viewer.tsx)基于 [assistant-ui 注册表源码](https://r.assistant-ui.com/base/diff-viewer.json)裁剪，保留补丁解析、行号和单栏与并排布局。已有结构化补丁，只需引入 `parse-diff`。

[assistant-ui 组件目录](https://www.assistant-ui.com/components)也提供完整对话方案。[只读 Thread](https://www.assistant-ui.com/elements/shared-conversation)已用合成问答验证可展示主、子消息。[MarkdownText](https://www.assistant-ui.com/elements/markdown-text)依赖消息片段上下文，[ToolGroup](https://www.assistant-ui.com/elements/tool-group)仍需适配名称和按轮汇总。当前只读任务已有消息来源，单独采用 DiffViewer，省去整套消息转换和发送控件。若未来支持续聊，再评估完整 Thread。

## 代码高亮与会话视觉审阅

第六轮已确认以下调整。前述用户原文、每轮用量常显、完整工具名称和文件变更规则继续适用。

### 代码块与高亮

75 个本机会话的助理文本中，81 个代码块有 35 个标注语言。SQL 13 个、Java 11 个、Bash 和 Markdown 各 3 个、Python 2 个，XML、YAML、JSON 各 1 个。另有 46 个未标语言，其中 12 个位于非正常停止或中间步骤的消息。没有标签不代表一定是源代码。

| 候选 | 对当前页面的收益 | 限制与建议 |
| --- | --- | --- |
| [shadcn CodeBlock](https://ui.shadcn.com/docs/components/base/code-block) 与 [useHighlightedCode](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/registry/bases/base/hooks/use-highlighted-code.ts) | 沿用现有代码块。官方[高亮器](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/registry/bases/base/lib/highlighter.tsx)用 Shiki 的 JavaScript 引擎，按语言加载，亮暗配色可直接切换 | 已选用。补齐 Java 与 XML 后，语法表覆盖样本中全部已标语言。无语言或不支持时保持等宽原文，有标签则原样显示。复制从原始字符串取值 |
| [ReUI Code Block](https://reui.io/docs/components/base/code-block) | 同样支持 Shiki，提供折行、折叠、行级操作。[聊天示例](https://reui.io/r/base-nova/c-code-block-4.json)可参考 | 适合长文件审阅。当前普通围栏主要用于阅读和复制，整套移入会与现有代码块及 DiffViewer 重叠 |
| [assistant-ui Shiki](https://www.assistant-ui.com/elements/shiki-highlighter) 与 [Prism](https://www.assistant-ui.com/elements/syntax-highlighter) | 可独立渲染，不要求引入完整 Thread | [Shiki 示例](https://github.com/assistant-ui/assistant-ui/blob/ec5658f3802cc0d376774120f505414fe8b8ec98/packages/ui/src/components/react/assistant-ui/elements/shiki-highlighter.tsx)处理首尾空白时需要适配。Prism 的双主题渲染需避免同一段代码重复命中查找 |

复用 [CodeBlock](../src/renderer/src/components/ui/code-block.tsx) 时，要从 Markdown 围栏取出源码字符串。原版 [Reply](../src/features/sessions/renderer/reply.tsx) 将行内代码样式嵌入围栏，14px 乘以 0.9 后只有 12.6px。行内代码与围栏代码分别设置字号。普通围栏保持 14px 等宽，保留空行、缩进和换行符。文件补丁继续使用 DiffViewer。只在明确有结构的工具输入上考虑 JSON 高亮，输出原文不推断格式。

### MCP 工具与图标

本机 53 个会话共有 100 次可识别的 MCP 调用，其中主会话 98 次、子任务 2 次，涉及 2 个服务和 5 种工具名。原版 [Steps](../src/features/sessions/renderer/steps.tsx) 将这些调用统一显示成扳手与原始名称。

沿用 [shadcn Trace](https://ui.shadcn.com/docs/components/base/trace)，参考 [ReUI Chat Turn](https://reui.io/components/trace/c-trace-3)。摘要和明细均显示插头图标与完整原名，例如 `mcp__docs__search_api`。保留大小写、前缀和下划线，不拆分或重写服务名。仅按完整名称合并计数，查找也按原名进行。展开按调用顺序显示输入、输出和错误。

`mcp__服务__工具` 是本机样本中的命名方式。[MCP 工具规范](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)允许工具名含下划线，图标也是可选字段。来源有歧义时保留原始名称。按[图标规则](rules/ui-components.md#图标选用)核对后，使用已安装的 Lucide `Plug` 配文字识别 MCP，保留 Skill 的 `Sparkles`、子任务的 `GitFork` 和其他未知工具的 `Wrench`。无需加载远程图标。

### 字号、颜色与层级

以下为 1024 × 740 的 macOS Electron 合成样例。字号与行高取自实际渲染，颜色对比度按项目主题与背景合成后计算。[OpenAI 插件 UI 指南](https://developers.openai.com/plugins/concepts/ui-guidelines)面向 ChatGPT 内插件，页面未标注版本。这里只借鉴中性表面、少量强调色和有限字级，数值按 [Morty 的设计规范](../DESIGN.md)确定。

| 内容 | 原字号 / 行高 | 确认字号 / 行高 | 颜色及理由 |
| --- | --- | --- | --- |
| 用户原文、助理正文 | 16/24、16/28 | 保持 | 浅色正文在白底约 17.6∶1，深色正文在主背景约 13.3∶1。用户保留浅底气泡，助理保持无底色 |
| 时间、模型、Token | 13/18.6 | 13/20 | 保留辅助色和等宽数字。主背景上浅、深约 5.7∶1、6.4∶1。分隔点随字段换行，避免单独占一行 |
| 步骤摘要与工具名称 | 14/20 | 14/20 | 图标和次数用辅助色，MCP 完整原名用正文色，操作名加中等字重。失败用错误图标和文字 |
| 工具输入输出 | 12/20 辅助灰 | 14/22 正文色 | 输入、输出标签保留 12px 辅助色。工具输入、输出和错误保留原始换行并局部滚动 |
| 行内代码、围栏代码 | 14.4/28、12.6/20.5 | 14/28、14/22 | 围栏沿用主题弱底色和细边界。语言名 13px，复制入口放右侧。关键字紫、字符串绿、数值蓝，减少与错误提示混淆 |
| 表格和抽屉 | 14/20 | 保持 | 表头以字重与细线区分，限制列的最小可读宽度，过宽时只滚动表格。抽屉复用主页面字级 |
| 当前查找命中 | 跟随正文 | 保持 | 白字配强调蓝在浅、深主题中约 3.67∶1、3.49∶1。改用 link 底色、background 文字后约为 5.57∶1、8.33∶1 |

### 高亮与查找验证

- 在项目原有 CSP 下，Shiki 4.6.1 为 8 种已标语言和 `ts` 别名产生高亮。未标与未知语言保留纯文本。合成窗口未观察到外部 HTTP 请求或页面脚本错误。
- 比较 12 个内置主题。官方示例配色在候选代码底色上的部分样本低于 4.5∶1。采用 GitHub Light High Contrast 与 GitHub Dark Default 为基础并调整关键词、字符串颜色后，SQL 样例的最小对比度约 6.74∶1、7.99∶1。仍需覆盖其他语言的注释与罕见语法。
- [查找栏](../src/features/sessions/renderer/find-bar.tsx)按连续文本定位，跳过语言栏和复制按钮。已验证高亮异步加载前后、跨颜色片段、跨行、窄抽屉横向定位和原始 MCP 名称查找。
- 复制按钮向模拟剪贴板提交的字符串保留了首行缩进、中间空行和末尾换行。验证了拒绝写入时的失败反馈、未闭合围栏、空行与 CRLF，未改动系统剪贴板。

## Magpie 的取舍

[展开摘要和正文入口](https://github.com/yetone/magpie/blob/7d0aa4bf59ecfcbd091fb647af635cca5a75f4c4/internal/gui/assets/plugins/sessions/client.js#L1714-L1747)分开。[正文浮层](https://github.com/yetone/magpie/blob/7d0aa4bf59ecfcbd091fb647af635cca5a75f4c4/internal/gui/assets/plugins/sessions/client.js#L2031-L2064)支持跳到首尾和相邻提问。Morty 的主会话用独立页，顶栏返回可让用户随时回到原列表。只有子任务占用右侧抽屉。

[按轮次展示](https://github.com/yetone/magpie/blob/7d0aa4bf59ecfcbd091fb647af635cca5a75f4c4/internal/gui/assets/plugins/sessions/client.js#L1954-L2026)让用户先看问题和回答。步骤首次展开再渲染，长记录分段继续读取。遇到中断或失败时，直接标明状态，避免将最后一句进度误作最终回答。

[子任务树](https://github.com/yetone/magpie/blob/7d0aa4bf59ecfcbd091fb647af635cca5a75f4c4/internal/gui/assets/plugins/sessions/client.js#L1666-L1711)按父级标识关联。Morty 优先在派发的位置显示子任务，避免把入口藏在折叠步骤里。只能确认所属会话时，集中列在「子任务」下，不按时间猜归属。

## AiPro 全量核查

2026-12-14 对[应用读取范围](../src/features/usage/main/register-usage.ts)做了一次本机只读核查。统计覆盖当时可见的全部主会话、子任务和会话元数据。仅保留汇总结论。下文的消息和调用数量均按更新后的最终状态计算。

| 核查对象 | 结果 | 对展示的影响 |
| --- | --- | --- |
| 文件 | 75 份主记录、55 份子任务记录、75 份元数据。共 15,229 条日志事件，没有解析错误或跳过的文件 | 75 个主会话都能找到元数据。正文需要独立读取，现有[用量快照](../src/providers/aipro/provider.ts)只保存统计字段 |
| 轮次 | 主会话有 95 条普通用户消息和 4 条内部用户消息。4 条内部消息均紧跟长度截断，涉及 3 个会话 | 合并后有 88 轮以 stop 结束，其中 1 轮末条没有正文。另有 5 轮止于调用、1 轮报错、1 轮缺少结束标记 |
| 工具 | 6,589 条工具更新归并成 3,296 次调用，3,237 次成功、56 次失败、3 次只有运行记录 | 没有结束记录时显示「未记录结果」。19 轮出现过工具错误，其中 14 轮最终正常停止，步骤失败与整轮失败要分开 |
| Skill | 131 次调用全有名称，共 11 个不同名称，124 次成功、7 次失败 | 折叠标题能展示确切名称。68 轮包含 Skill，单轮最多 4 个不同名称 |
| 长度 | 单轮最多 94 次工具调用、11 种普通工具。40 轮超过 4 种普通工具。单份工具输出最长 65,607 个 UTF-16 码元 | 长输出进入视口再读取，避免列表和抽屉一起加载全文 |
| 子任务 | 23 个主会话派发 55 个子任务，52 个完成、3 个取消。17 轮派发至少两个，12 轮重复使用同类 Agent。样本均为第一层 | 同类任务分别保留入口。55 个任务都能准确定位派发消息，只有 54 份指令文本完全相等。按标识关联，不能靠文本或时间猜测。更深层级尚无真实样本 |
| 模型与输出 | 95 轮中有 88 轮包含多个主 Agent 步骤。23 轮派发子任务，其中 11 轮至少有一个子任务的末次模型与主 Agent 不同 | 末次回复模型与整轮用量的范围需要区分。124 次成功 Skill 调用的输出长度中位数为 7,875 个 UTF-16 码元，全部超过 6 行或 600 个码元 |
| Markdown | 以 GFM 解析，助理文本中有 280 张表格、81 个代码块、5,876 处行内代码。用户角色文本中有 10 张表格和 19 个代码块 | 两侧都需要考虑长内容。36 个助理文本片段含 HTML 语法节点，按文本转义，禁用原始 HTML 执行和远程加载 |

### 从事件还原阅读顺序

1. 用主会话和任务区分记录。按文件内顺序处理事件，不把不同文件的序号混排。按消息 ID 和片段 ID 更新原位内容。19 次 `message.clear-parts` 中共清掉 1 条文本和 1 条推理片段，忽略清除事件会显示已撤回内容。
2. 通过 `message.parentId` 把助理步骤归到对应用户输入。正文在 `part.put` 的文本片段中。普通工具名取 `part.tool`，Skill 名取对应调用的 `state.input.name`。最终结果和错误随工具状态更新。重放记录不执行其中的操作。
3. 在同一会话内，用 `agent-run.put` 的 `parentCallId` 匹配派发工具的 `callId`。55 个运行 ID 都与工具结果的 `metadata.taskId` 及子记录的 `taskId` 相符。按 `agent-history.link` 选择该任务当前的 `fileId`。运行状态为取消时，保留「已取消」，避免只显示外层工具失败。
4. 详情只读取展示所需字段。消息、输入、输出、错误和补丁保留记录中的敏感值，界面不做遮盖。仅展示记录中的思考正文和有效时长。提供商回传数据和应用内部异常不展示。诊断日志不写入正文或凭据。需要区分日志更新与用量变动，正文更新不能只依赖统计版本号。[本地读取与输出约束](rules/security.md)

## Agent 回复的 Markdown 选型

已选用 `react-markdown` 和项目已有的 `remark-gfm`。会话详情的输入是本地已保存的文本片段。保留截断处的原文、正确显示表格和代码，比自动补全尚未生成的标记更重要。

### 开源项目的实际调用路径

以下链接指向核查时的固定版本。表中区分了业务应用、示例项目和组件库，未运行这些上游应用。

| 项目 | 助理正文如何渲染 | 可借鉴之处 |
| --- | --- | --- |
| Cline · VS Code | [ChatRow 的文本分支](https://github.com/cline/cline/blob/df56020eed56a6f375e39f04746968d41d0b4df6/apps/vscode/webview-ui/src/components/chat/ChatRow.tsx#L862-L878)经 [MarkdownRow](https://github.com/cline/cline/blob/df56020eed56a6f375e39f04746968d41d0b4df6/apps/vscode/webview-ui/src/components/chat/MarkdownRow.tsx#L2-L8)调用 [MarkdownBlock](https://github.com/cline/cline/blob/df56020eed56a6f375e39f04746968d41d0b4df6/apps/vscode/webview-ui/src/components/common/MarkdownBlock.tsx#L20-L112)。用 marked 分块，再用 react-markdown、remark-gfm 和 rehype-highlight 渲染 | 分块适合持续增长的回复。当前已有片段边界，先复用表格和代码的渲染方式 |
| Roo Code | [ChatRow](https://github.com/RooCodeInc/Roo-Code/blob/b867ec9145750d0ae1ff7f02d35406e9bf2a0b16/webview-ui/src/components/chat/ChatRow.tsx#L1182-L1196)经 [Markdown](https://github.com/RooCodeInc/Roo-Code/blob/b867ec9145750d0ae1ff7f02d35406e9bf2a0b16/webview-ui/src/components/chat/Markdown.tsx#L7-L27)调用 [MarkdownBlock](https://github.com/RooCodeInc/Roo-Code/blob/b867ec9145750d0ae1ff7f02d35406e9bf2a0b16/webview-ui/src/components/common/MarkdownBlock.tsx#L256-L326)。react-markdown 配合 GFM 和数学插件，围栏代码另外交给 CodeBlock | 适合 Morty 将正文与 shadcn CodeBlock 分开处理。数学公式和图表插件另计 |
| Vercel AI Chatbot 与 Cloudflare Agents 示例 | Vercel 的[消息文本](https://github.com/vercel/ai-chatbot/blob/a8989b522fa3672a2ae52f053105e40993b36ca1/components/chat/message.tsx#L175-L187)交给 [MessageResponse](https://github.com/vercel/ai-chatbot/blob/a8989b522fa3672a2ae52f053105e40993b36ca1/components/ai-elements/message.tsx#L321-L336)，用 Streamdown 及中日韩文本、代码、数学和 Mermaid 插件。[Cloudflare 示例](https://github.com/cloudflare/agents/blob/8196f50e7e6ce9876b708503aa4a2835fa9d8865/examples/ai-chat/src/client.tsx#L523-L539)把动画限定在正在生成的末条助理回复 | 若以后需要边生成边阅读，可重新评估。shadcn 的[流式消息示例](https://ui.shadcn.com/docs/ai-elements/base/message)也选择 Streamdown |
| assistant-ui | [MarkdownText](https://www.assistant-ui.com/elements/markdown-text)从[消息片段上下文](https://github.com/assistant-ui/assistant-ui/blob/ec5658f3802cc0d376774120f505414fe8b8ec98/packages/react-markdown/src/primitives/MarkdownText.tsx#L211-L228)取值，底层仍调用 [ReactMarkdown](https://github.com/assistant-ui/assistant-ui/blob/ec5658f3802cc0d376774120f505414fe8b8ec98/packages/react-markdown/src/primitives/MarkdownText.tsx#L71-L82) | 已经使用 Thread 的页面可以直接组合。仅采用 DiffViewer 不需要把全部对话转换成 ThreadMessage |
| OpenCode v1.4.0 | [文本片段](https://github.com/anomalyco/opencode/blob/98325dcdc6a566de6b7ab42cc87af544bed3658d/packages/ui/src/components/message-part.tsx#L1451-L1482)区分生成中和已完成状态。[该版 Solid 组件](https://github.com/anomalyco/opencode/blob/98325dcdc6a566de6b7ab42cc87af544bed3658d/packages/ui/src/components/markdown.tsx#L249-L309)组合 marked、DOMPurify 和 morphdom | 生成状态与阅读状态值得区分。移植到 React 需重做 DOM 更新和生命周期管理 |

### 同一份静态回复的对照

在临时目录用 Chrome 运行三套配置。相同合成输入覆盖中文、表格、任务列表、行内代码、围栏代码、未闭合的加粗标记、HTML 示例、链接和外部图片。三者均保留未闭合标记和 HTML 字面文本，能显示表格、任务列表与代码。链接和图片都替换为文本，测试期间没有资源请求。此结论限于下列配置。

| 方案 | 关键配置 | 最小入口增加的 gzip 体积 |
| --- | --- | ---: |
| [react-markdown](https://github.com/remarkjs/react-markdown) 10.1.0 | [remark-gfm](https://github.com/remarkjs/remark-gfm) 4.0.1，无 rehype-raw | 49.0 KiB |
| [assistant-ui 只读对话](https://www.assistant-ui.com/elements/shared-conversation) | @assistant-ui/react 0.15.40、@assistant-ui/react-markdown 0.14.27、MarkdownTextPrimitive 和 GFM，关闭平滑输出 | 122.8 KiB |
| [Streamdown](https://streamdown.ai/docs/configuration) 2.8.3 | 使用 [streamdown/core](https://streamdown.ai/docs/security) 关闭原始 HTML 解析，静态模式，关闭未完成标记修补与操作控件 | 134.7 KiB |

使用 React 19.3.1、esbuild 0.28.2、ES2022 和 production 压缩，减去相同 React 纯文本入口的 gzip 字节数。assistant-ui 一项包含只读消息上下文。未计入样式和额外高亮插件。这是独立示例的依赖成本，不能据此推断 Electron 安装包大小或渲染速度。

### 展示边界

- 助理正文与子任务回复共享渲染方式。助理回复中的普通代码围栏交给 CodeBlock，表格和长代码在各自区域内滚动。
- 保留 HTML 标签的字面文本，避免使用会丢失示例标签的 `skipHtml`。地址和图片说明只作文本呈现，不自动加载资源。
- 文件编辑结果按结构化工具状态交给 DiffViewer。Markdown 中的 diff 围栏保留代码示例的语义，不能据此声称文件已改动。

## 文件变更

成功的编辑有 122 次，成功的写入有 154 次。全部 276 次都在 `state.metadata.display.result` 中提供了 `patch`、`before`、`after` 和增删行数。13 份补丁含多个不连续区段，最多 8 段。所有比对均在内存中完成，未读取或修改补丁指向的文件。

| 候选 | 同一批成功补丁的结果 | 取舍 |
| --- | --- | --- |
| [assistant-ui DiffViewer](https://www.assistant-ui.com/design/components/diff-viewer) | 用[注册表组件](https://r.assistant-ui.com/base/diff-viewer.json)的解析函数和 parse-diff 0.14.0 验证，276 份增删内容、数量与区段数均符合对照 | 已选用。支持统一和并排视图。原组件将区段平铺，需补充区段分隔、中文文案并对齐项目按钮和对比度 |
| [ReUI 统一补丁示例](https://reui.io/r/base-nova/c-code-block-18.json) | parseUnifiedDiff 的增删行数有 274 份一致。另 2 份均将以三个减号起头的删除行跳过 | 可借鉴双行号和增删标记。本次不采用其内置解析器 |
| [jsdiff](https://github.com/kpdecker/jsdiff) 与 [shadcn CodeBlockLine](https://ui.shadcn.com/docs/components/base/code-block) | diff 9.0.0 解析后，276 份补丁在内存中从 before 严格还原到 after，全部逐字一致 | 作为校验对照和备选。自行组合需要维护行号、区段与并排布局 |
| [assistant-ui CodeDiff](https://www.assistant-ui.com/elements/code-diff) | 可传文件名、行数组和统计 | 适合短摘要。仍要自行解析补丁，完整审阅优先 DiffViewer |

8 次失败操作中有 6 次也带补丁，必须标为「未应用」，不计入成功改动。仅有代码示例或命令输出时，保持其原始来源。补丁无法可靠解析时展示转义后的原文，不推测变更。缺少记录时不从当前工作区补读历史文件。

## 验收记录

用合成内容在隔离的 Chrome 实例中实测。1024 × 640 浅色与 1280 × 720 深色下，左右对齐、步骤展开、键盘打开抽屉、Esc 关闭和焦点归还通过。另测 94 次调用的合成轮次，展开前后触发器纵坐标相同，关闭抽屉后原入口位置不变。Markdown 表格、代码块与 DiffViewer 在 1024 像素单栏、1280 像素并排及 436 像素单栏下无页面横向溢出。

2026-12-14 在 macOS 的 Electron 窗口完成以下检查。结果限当次数据与设备。

- [隔离窗口测试](../tests/sessions/smoke.mts)覆盖首次加载骨架、查询失败、展开全文、子任务查找与关闭、窗口宽度切换、正文更新、跨菜单回看和列表焦点恢复。另用合成记录验证了加载失败后的重试、亮暗主题与 200%、400% 页面缩放下的横向溢出。
- 本机只读打开 4 页共 75 个真实会话，核对 95 轮用量与列表总量，逐个打开 55 个子任务抽屉。展开主、子对话中的 144 组步骤，检查 3,241 次工具和 Skill 调用的图标与输出区域，其中包含 131 次 Skill 调用。抽查 6 次完整输出。
- 276 份成功补丁进入文件变更视图，6 份失败补丁标记为未应用。75 次返回均恢复源按钮焦点。自动化检查未发现页面脚本错误、外部资源请求或对话区横向溢出。
- 实际会话原文只在本机展示。报告和截图不包含真实会话内容。上述记录来自高亮启用前的版本。启用后再次打开 75 个会话与 55 个抽屉，69 个正文代码块中有 35 个高亮、34 个按原文回退，100 次 MCP 调用均匹配插头图标。测试设备为 macOS。
