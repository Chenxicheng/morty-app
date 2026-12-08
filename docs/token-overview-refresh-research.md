# Token 概览的缓存展示与刷新

A 版已选定。摘要、用量趋势和排名各用一张 Card。工具栏左侧为时间范围按钮组，右侧为起止日期、自动刷新周期和手动刷新入口。模型以列表展示。

## 总 Token 与缓存

「总 Token」标题内提供两个口径，选项保存在本机。默认使用会话记录的输入加输出；「不含缓存（估算）」从输入中减去缓存读取后再加输出。摘要、趋势柱、图表提示及模型排名的输入、总量、顺序和占比同步更新。缓存读取量、缓存读取占比、推理和调用次数仍使用原始记录。若所选时段有缓存写入或单条记录读取超过输入，该时段只能查看会话记录口径。交互参考 [Magpie 概览](https://github.com/yetone/magpie/blob/71d7116cfb3e9157df23af60c05f96d279372f8a/internal/gui/assets/plugins/usage/page.js#L1068-L1099)和 [ReUI 单选菜单示例](https://reui.io/r/base-nova/c-dropdown-menu-7.json)。

趋势图使用输入、输出两段堆叠柱，缓存口径只影响输入段。缓存摘要第三行显示[缓存读取占比](../GLOSSARY.md)，输入为零时显示「—」。推理继续在摘要中单列。第四栏按会话记录展示[模型调用](../GLOSSARY.md)总数和其中的失败次数。

Magpie 的网关会预先从输入中扣掉缓存部分，因此它可以提供「含缓存」切换。Aipro 样本逐条满足缓存读取 ≤ 输入，但仅凭数值关系无法证明生产端已扣除缓存。举例来说，输入 100、输出 20、缓存读取 80 时，含缓存时柱高为 120，扣除读取后的估算柱高为 40。如果再堆叠 80，柱高会变成 200，与所选的总量公式冲突。[Magpie 的缓存开关](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L1068-L1099) · [网关输入口径与趋势图](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L1274-L1311)

本机有用量的回复都标记为 OpenRouter。其 Responses API 示例给出输入 1,300、输出 60、其中缓存读取 900，总数为 1,360；同一文档还注明 Anthropic Messages 接口使用不同的输入定义。目前未取得 Aipro 写入这些字段的映射，建议在「总 Token」旁明确写出计算式。[OpenRouter 用量口径](https://openrouter.ai/docs/cookbook/administration/usage-accounting)

## 刷新周期

Magpie 的概览默认 5 秒，可选关闭、5 秒、10 秒、30 秒、1 分钟、5 分钟、15 分钟和 30 分钟，选择保存在本机。右侧另有立即刷新。离开用量页或隐藏窗口后，自动计时暂停。Aipro 沿用这些档位和可见性规则，重新打开时核对一次，手动和定时刷新共用同一次在途读取。即使汇总未变，最近成功检查时间也可更新在刷新按钮的提示中。[Magpie 刷新控件](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L6371-L6410) · [在途读取与可见性](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L6413-L6501)

## 本机对照

84 个 JSONL 文件，共 39.58 MiB，最大单文件 1.77 MiB。三种方案均按回复标识保留最后用量，1,393 条助手回复的汇总一致，其中 1,390 条记录到非零用量。

| 方案 | 首次扫描 | 首扫峰值 RSS | 无变更再次刷新 | 再次读取的正文 |
| --- | ---: | ---: | ---: | ---: |
| 整文件读取后逐行解析 | 91.1 ms | 79.4 MiB | 87.0 ms | 39.58 MiB |
| 逐文件流式解析 | 112.6 ms | 69.3 MiB | 104.7 ms | 39.58 MiB |
| 流式解析并跳过未变文件 | 116.2 ms | 69.5 MiB | 3.5 ms | 0 B |

每种方案用独立 Node 26.14.0 进程连续做首次扫描和无变更刷新，计入目录枚举、文件信息读取与解析。先预热，再交错执行六轮，表中为中位数。RSS 是进程高水位；读取量是应用读取的正文大小。文件系统缓存已热。冷盘、持续写入负载、完整 Electron 进程内存和 Windows 均未测。

## 库与实现取舍

| 候选 | 能复用什么 | 对本项目的取舍 |
| --- | --- | --- |
| Node 文件 API | 目录枚举、文件标识、大小、修改时间和流式逐行读取 | 推荐作首版读取层，无新增运行时依赖。每次只重算变化文件的贡献，仍要检查目录和文件信息。[Node 文件 API](https://nodejs.org/api/fs.html) |
| ccusage | 已支持多种编程助手的本地用量报表和 JSON 输出 | 官方数据源清单未列出 Aipro。相似字段不足以复用其读取器，仍需识别 Aipro 的消息更新与子任务。[支持的数据源](https://ccusage.com/guide/getting-started) |
| Chokidar | 跨平台合并、规范化文件变更通知 | 需要亚秒级响应或实测目录扫描成为瓶颈时再考虑。它会维护监听状态；原子替换、漏报后的校正和用量解析仍由应用负责。[Chokidar](https://github.com/paulmillr/chokidar) |
| ReUI Data Grid、shadcn Card / Button Group | Base UI 排名表、分区容器和工具栏 | 沿用项目的 base-nova。排名默认按总 Token 降序；目前只有 3 个模型和 5 个 Agent，普通表格渲染即可，不启用虚拟滚动。[ReUI Data Grid](https://reui.io/docs/components/base/data-grid) · [Card](https://ui.shadcn.com/docs/components/base/card) · [Button Group](https://ui.shadcn.com/docs/components/base/button-group) |

首次打开概览时由主进程逐文件流式读取。同一回复的多次更新在文件内去重，完成该文件后释放回复明细，只留分时、模型、Agent 的汇总和会话归属。之后比较文件标识、大小和修改时间；新增或变化的文件替换自己的汇总，已删除文件撤销贡献。刷新失败保留上一份成功快照并提示重试；正在写入的不完整尾行留到下次。筛选使用已有汇总。只把展示需要的数字和名称传给 renderer。

这一方案在单个文件持续追加时仍会重读该文件。下一步可按字节偏移读取追加内容，但要保存最后完整行和受更新回复的旧值，在截断、替换时回退重算；会增加常驻状态。合成样例中，142 B 首读后，两次追加只需读 37 B 和 247 B，跨刷新补齐的半行与同回复更新均得到和全读一致的结果。是否升级取决于真实持续写入时的测量。

概览用 ReUI Frame 展示摘要和模型列表。趋势卡采用 shadcn Chart，自动刷新与模型排序沿用 ReUI 的 [Select 示例](https://reui.io/r/base-nova/c-select-1.json)。

## 空态、反馈与图表配色复核

### 参考实现

Magpie 的 Overview 按所选时段有无调用判空。时段和刷新工具栏保留，四项统计、柱图与排行让位给时段说明。首次或更换时段需要远程读取时，先显示四个指标和费用骨架；已有快照的刷新直接保留内容。它的同色深浅柱表示输入与输出，缓存可并入输入段，其样式没有处理虚线跨柱的场景。[空态](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L1229-L1259) · [加载](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L647-L673) · [柱图](https://github.com/yetone/magpie/blob/eb94c49966de706b336ebdc8e4ed7020b6eba4a3/internal/gui/assets/plugins/usage/page.js#L1289-L1311)

Aipro 在所选时段既无有用量的回复、也无已结束的模型调用时显示空态。建议保留工具栏，并根据可执行的下一步显示内容：

- 所选时段为空、其他时段有记录：说明具体时段，给出「查看全部记录」。
- 已成功读取、所有时段都为空：提示「还没有用量记录」，说明在 Aipro 完成一次模型调用后即可刷新。
- 会话目录缺失、读取或解析失败：说明对应原因，原处提供重试；有上次成功的结果时保留它。
- 首次打开和首次读取共用与摘要、图表、表格轮廓一致的骨架；切换时间范围直接使用内存汇总。自动刷新和手动刷新都保留上一帧数据。

刷新图标按钮保留可访问名称「立即刷新」。悬停或键盘聚焦显示用途，点击或按 Enter 后立即刷新，同时在按钮旁显示「正在刷新」及完成后的检查时间，失败原因在数据区继续可见。Tooltip 使用受控开合，支持 Esc；减少动态效果时以静态图标配文字反馈。Lucide Animated 的 refresh-cw 有旋转动效，可按刷新状态驱动。Base UI 的默认点击行为会关闭 Tooltip，单独设置 title 无法满足点击后给反馈的要求。[动态图标源码](https://lucide-animated.com/r/refresh-cw.json) · [ReUI 图标 Tooltip 示例](https://reui.io/r/base-nova/c-tooltip-3.json) · [Base UI Tooltip](https://base-ui.com/react/components/tooltip)

模型列表默认按总 Token 排序，可按调用次数降序排列，并在本机记住选择。排序只改变行序。模型名下显示调用数与已有失败数，右侧显示当前缓存口径的总 Token。按调用次数排序时，同次数的模型按 Token 降序。按 Token 排序时，同用量的模型按调用次数降序。输入、输出和缓存读取列于主数值下方。零用量的失败调用也计入模型调用。

模型排名采用两行列表。模型名和调用结果在左侧，占比条旁显示百分比，总 Token 右对齐，输入、输出和缓存读取各占固定一列。窄窗口将占比移到下一行并显示「Token 占比」。时段内总量为零时显示「无 Token」。中间的百分比始终按 Token 计算。结构参考 [IBM Carbon 的只读列表](https://carbondesignsystem.com/components/structured-list/usage/)，数值对齐参考 [GOV.UK 表格数字排版](https://design-system.service.gov.uk/components/table/#numbers-in-a-table)，百分比与条形配对参考 [ReUI Progress](https://reui.io/components/progress/c-progress-1)。

### Kimi 实测与项目映射

使用浏览器 MCP 在 Chrome 中打开 Kimi 公开首页。实测根元素为浅色主题，读取根元素生效的 CSS 自定义属性。深色栏取自该页面引用的样式表中 `:root.dark` 的声明，本次未切换深色。侧栏导航文字的计算色为 rgba(0, 0, 0, 0.9)。公开首页未观察到使用这五个颜色的图表。[Kimi 首页](https://www.kimi.com/) · [本次核对的公开样式表](https://statics.moonshot.cn/kimi-web/assets/CeAMm5Qr.css)

| Kimi 变量 | 浅色实测 | 深色声明 | 项目基础变量 |
| --- | --- | --- | --- |
| `--Colors-KMBlue` | `#1783FF` | `#1A88FF` | `--chart-1` |
| `--Colors-Purple` | `#985FFB` | `#A16BFF` | `--chart-2` |
| `--Colors-Orange` | `#FF9500` | `#FF9F0A` | `--chart-3` |
| `--Colors-PositiveGreen` | `#16C456` | `#16C456` | `--chart-4` |
| `--Colors-Red` | `#FF3849` | `#FF4756` | `--chart-5` |

五组颜色与项目基础值逐项相同。调整前，概览绘图时通过 color-mix 与带透明度的前景色混合。Chromium Canvas 依照现有样式在对应卡片底色上依次绘制柱子和线，按最终像素的相对亮度测得：缓存线压在输入柱上时，浅色约 1.07∶1、深色约 1.04∶1；压在输出柱上分别约 1.24∶1、1.42∶1。按实心像素测量，抗锯齿边缘会另有差异。[项目主题](../src/renderer/src/assets/main.css)

### 图表实现与早期配色

ReUI 的免费多系列柱图提供容器、图例与 Tooltip 的组合示例；其公开组合图目录归入 Pro。旧版概览基于免费 c-chart-2 组合调整为两个堆叠 Bar 和一条同轴 Line，沿用已安装的 Recharts，保留键盘读数和隐藏缓存线的开关。[ReUI 免费示例](https://reui.io/components/chart/c-chart-2) · [官方 registry 源码](https://reui.io/r/base-nova/c-chart-2.json) · [组合图目录](https://reui.io/blocks/chart/composed-chart.md)

早期版本曾用蓝、橙两个类别色，缓存采用莓色虚线。浅色主题的输入、输出、缓存线依次为 `#438AC7`、`#BA6D13`、`#47102F`；深色主题依次为 `#4576A5`、`#AD6616`、`#FFE3F0`。缓存线与两种柱填色的最低对比度为浅色 3.82∶1、深色 3.73∶1。两柱直接相邻的对比度约 1.1∶1，采用输入柱的卡片底色细边界并保留精确读数。两套柱填色与各自卡片底色至少 3.44∶1。小字号指标文字另行确保 4.5∶1。三种绘图用途共用同一组图例令牌，当前取值见下文。IBM Carbon 建议以有区分度的类别色表达不同序列；WCAG 2.2 对理解图形所必需的相邻视觉信息规定 3∶1，并给出使用对比分隔边界的方法。[IBM Carbon](https://carbondesignsystem.com/data-visualization/color-palettes/) · [WCAG 2.2 非文本对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) · [G209 边界](https://www.w3.org/WAI/WCAG22/Techniques/general/G209)

### Strata 首页图表用色复核

浏览器在浅、深主题下分别检查了可见 SVG、图例、状态条和指标文字。首页的 `--chart-1` 到 `--chart-5` 是灰阶，依次为 `#D4D4D4`、`#737373`、`#525252`、`#404040`、`#262626`。实际的彩色序列引用下表的状态令牌。HEX 取自该版本官方 CSS 中的 sRGB 声明，Chrome 采用 Lab 声明，将生效值绘制到 sRGB Canvas 读回，成功、警告、信息分别为 `#00BC7D`、`#F0B100`、`#8E51FF`，失败为浅色 `#E7000B`、深色 `#FF6467`。[Strata Overview](https://strata-observability.reui.io/) · [主题样式](https://strata-observability.reui.io/_next/static/immutable/chunks/0bl74l9r3f0an.css)

| Strata 令牌 | sRGB 声明（浅 / 深） | 首页用途 |
| --- | --- | --- |
| `--success` → `--color-emerald-500` | `#00BB7F` | Success Rate 折线和渐变面积、Succeeded 柱、Healthy 状态条 |
| `--warning` → `--color-yellow-500` | `#EDB200` | 低于 SLO 的点、Timed Out 柱与比例条 |
| `--destructive` | `#E40014` / `#FF6568` | Failed 柱与比例条、Failing 状态条 |
| `--info` → `--color-violet-500` | `#8D54FF` | Active Jobs 的 Paused 状态条 |
| `--foreground` | `#0A0A0A` / `#FAFAFA` | 顶部四个 KPI 的主数字 |
| `--muted-foreground` | `#737373` / `#A1A1A1` | 次要文字、以 60% 不透明度绘制的参考虚线 |

Run Time 用 20% 状态色与卡片底色作 OKLab 混色绘制柱身，上沿用原色。Success Rate 的曲线保持实色，面积由 25% 不透明度淡至透明。缓存读取是数据序列，整条线必须在柱子和卡片两种背景上都能辨认；Strata 的参考虚线只表示阈值，其透明度不宜照搬。

本轮另用浏览器重读 Kimi 首页浅色根元素，「Kimi 实测与项目映射」中的五个基础变量与项目数值吻合。首页 body 背景为 `#FBFAF9`，与本地浅色侧栏一致，首页文字为 `rgba(0,0,0,.9)`。项目的用量柱、缓存线和摘要文字另有本地颜色定义，首页也没有观察到可用于核对的用量图。[Kimi 首页](https://www.kimi.com/) · [本地主题](../src/renderer/src/assets/main.css)

### 概览的图标、图表与文字配色

当前概览采用[同色分层方案](usage-color-system.md)。以下记录上一版的实现与测量结果。

Kimi 提供绿色基准及部分基础色，Strata 提供柱图画法，具体指标的颜色和亮暗搭配由项目定义。概览的四个摘要图标与刷新图标使用同一绿色。Kimi 原绿 `#16C456` 与白底的对比度为 2.32∶1，浅色图标采用同色相的 `#119943`，深色用原绿。输入柱呈紫色，输出柱呈绿色。柱身含 20% 序列色，柱顶最多 3px；不足 3px 的区段按实际高度填色。缓存读取使用蓝调虚线，图例和 Tooltip 沿用相同的序列色。[主题令牌](../src/renderer/src/assets/main.css) · [趋势图](../src/features/token-overview/renderer/usage-trend.tsx)

摘要数字按角色使用绿色（总量）、蓝色（缓存）、紫色（推理）与琥珀色（回复数）。Electron 在对应主题的实际卡片背景上取样后，四个数字的最低对比度为浅色 5.88∶1、深色 6.42∶1。绿色图标对卡片为 3.71∶1、7.11∶1；缓存线跨过柱身或柱顶时最低为 3.55∶1、3.08∶1。比值按实心像素计算。[当前指标文字令牌](../src/renderer/src/assets/main.css)
