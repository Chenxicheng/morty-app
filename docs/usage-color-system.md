# Aipro 图表与字体颜色

本版基于 Kimi 浅色变量设计图表、数字、标签、正文和状态文字。深色主题沿用相同的类别含义，在深色卡片上调整明度。预览使用 2026-11-08 至 2026-12-07 的本机用量快照；产品概览只将同色绿用于输入、输出及其数值。工作区和卡片沿用应用主题，图标继承标签或按钮的前景色，总量和排名占比使用中性色。缓存用紫色，推理用蓝色，回复用蓝灰色。具体取值见[主题变量](../src/renderer/src/assets/main.css)和[趋势图](../src/features/token-overview/renderer/usage-trend.tsx)。

趋势卡片采用 [ReUI c-chart-1](https://reui.io/components/chart/c-chart-1) 的基础柱图、横向网格与 Tooltip 排布。用量趋势只展示一张图，在同一刻度上绘制堆叠柱与缓存线。概览的 Token 读数统一按千进位显示 K、M、B、T。

## 色相和画法

输入与输出共用 Kimi 绿 `#16C456` 的派生色，独立分类图保留橙色，缓存取紫 `#985FFB`，推理、回复与正文使用不同比例的蓝 `#1783FF`。红 `#FF3849` 用于失败状态。以下取值为项目用途色，五个基础值另存为 `--ac-base-*`，可追溯到原色。

Strata Overview 的 Run Time 图以较淡的柱身表示区段，用更清楚的顶边标记高度。其状态图使用成功、警告和失败色。本案借用淡填充、实色顶边和弱网格的做法，图例仍按输入、输出和缓存解释。可对照 [Strata Overview](https://strata-observability.reui.io/)、[Strata Sources](https://strata-observability.reui.io/sources) 和 [Kimi](https://www.kimi.com/)。

## Magpie 的视觉层级及本地取舍

以下核对 Magpie 提交 `e1247672` 的 Usage Overview。默认强调色在浅色主题为 `#4F46E5`，暗色为 `#A5B4FC`。CSS 将两个区段的背景都设为同一个 accent，输入的 opacity 为 0.38。排行条使用同一 accent，opacity 为 0.7。每一柱按照所选时段峰值归一，用总高度表示用量，顶段表示输出；勾选含缓存口径时，缓存可纳入下段。[主题令牌](https://github.com/yetone/magpie/blob/e12476728ce5f842c7115a1a85af0c7385cbbef1/internal/gui/assets/app.css#L24-L33) · [绘图样式](https://github.com/yetone/magpie/blob/e12476728ce5f842c7115a1a85af0c7385cbbef1/internal/gui/assets/app.css#L1632-L1652) · [柱高计算](https://github.com/yetone/magpie/blob/e12476728ce5f842c7115a1a85af0c7385cbbef1/internal/gui/assets/plugins/usage/page.js#L1289-L1313)

从实现可以读出三个层次。先比较整柱高低，随后辨认浅底段和实色顶段；具体读数和日期再通过悬停查看。KPI 主数字使用字重和字号建立层级，单位、标签、说明用辅助文字色。折线、面积和不同状态可以有自己的编码；这里观察到的同色分段适用于同一总量的组成部分。[KPI 样式](https://github.com/yetone/magpie/blob/e12476728ce5f842c7115a1a85af0c7385cbbef1/internal/gui/assets/app.css#L1610-L1617)

研究预览沿用低饱和绿，将输入画成浅色底段、输出画成实色顶段；薄边界帮助读出浅柱高度。缓存读取仍按 Aipro 原口径单列，以紫色虚线和菱形标记编码。指标保留彩色数字，标签统一为蓝灰色。排行的 `share` 令牌对固定卡面预混 70% 系列绿；若改用其他轨道颜色应重新混色。该研究预览曾提供下方输出刻度。产品概览在主图 Tooltip 中显示各项用量。

## 浅色配方

以下为 sRGB 通道加权混合，结果舍入为 8 位整数。使用带少量蓝调的灰作为混合色，可同时降低彩度、调整亮度。

| 用途 | Kimi 原色比例 | 混合色 | 使用位置 |
| --- | --- | --- | --- |
| 输入柱身 | 派生绿的 38% | 卡片底色 | 浅色下段 |
| 输出段与输入细边 | 60% | `#506477` | 输出按真实高度填充；输入细边用相同系列绿 |
| 指标大数字 | 45%；回复 9% | `#728093` | 24px 及以上、字重 700 |
| 常规指标字 | 35%；回复 8% | `#4D5969` | 表格、标签、Tooltip 和小字号数值 |
| 缓存虚线 | 52% 紫 | `#4D5969` | 2.4px 虚线，加卡面色底描边与菱形标记 |

输入占本次快照总量的 98.18%，其柱身对整体观感影响最大。上一版使用独立的绿、橙区分输入与输出。预览可在相同数据下对照两个版本。输出最高日 288,983 Token，在 2,200 万的主图纵轴上只有约 2px。研究预览曾增加独立输出刻度用于比较细段。产品主图按真实比例堆叠，读数统一使用千进位缩写。

## 研究预览的完整色表

生产概览在 main.css 中维护已使用的角色，跟随应用的 .dark 主题。包含扩展类别与状态的完整研究色表位于预览包的 `aipro-color-tokens.css`。默认浅色，可通过 `.dark` 或 `data-ac-theme="dark"` 切换。下表名称均带 `--ac-` 前缀。

| 用途 | 令牌后缀 | 浅色 | 深色 |
| --- | --- | --- | --- |
| Kimi 浅色原色 · green | `base-green` | `#16C456` | `#16C456` |
| Kimi 浅色原色 · orange | `base-orange` | `#FF9500` | `#FF9500` |
| Kimi 浅色原色 · purple | `base-purple` | `#985FFB` | `#985FFB` |
| Kimi 浅色原色 · blue | `base-blue` | `#1783FF` | `#1783FF` |
| Kimi 浅色原色 · red | `base-red` | `#FF3849` | `#FF3849` |
| 工作区 | `workspace` | `#F7F9FC` | `#171B23` |
| 卡片 | `surface` | `#FFFFFF` | `#202630` |
| 辅助网格 | `grid` | `#E6ECF1` | `#37404D` |
| 控件及卡片边界 | `border` | `#DDE4EB` | `#434D5C` |
| 强调底色 | `surface-tint` | `#E8F6F1` | `#223738` |
| 普通标题和正文 | `text` | `#3E5068` | `#D7E1EF` |
| 辅助文字和坐标 | `text-muted` | `#5D718B` | `#C1D6F1` |
| 链接和焦点 | `link` | `#316FB7` | `#9CC4F4` |
| 绿色图标 | `icon` | `#2D9E63` | `#71D39A` |
| 输入柱身与图例 | `input-fill` | `#AFDAC4` | `#3D6258` |
| 输入顶边、折线和图例 | `input-edge` | `#2D9E63` | `#6CC598` |
| 输出实色 | `output-fill` | `#2D9E63` | `#6CC598` |
| 输出图例、折线 | `output-edge` | `#2D9E63` | `#6CC598` |
| 缓存虚线 | `cache` | `#745CB5` | `#CDC0F3` |
| 第四系列 | `series-4` | `#2E77C9` | `#6CA6E9` |
| 总量与输入小字 | `metric-total` | `#3A7E62` | `#94D2B7` |
| 总量与输入大数字 | `display-total` | `#499F78` | `#A3DFBF` |
| 输出数字 | `metric-output` | `#3A7E62` | `#94D2B7` |
| 输出数字 | `display-output` | `#499F78` | `#A3DFBF` |
| 缓存小字 | `metric-cache` | `#675B9C` | `#BEB2EB` |
| 缓存大数字 | `display-cache` | `#8371C2` | `#CDBEF4` |
| 推理小字 | `metric-reasoning` | `#3A689E` | `#95BDED` |
| 推理大数字 | `display-reasoning` | `#4981C4` | `#A4CAF5` |
| 回复小字 | `metric-replies` | `#495C75` | `#BED0E7` |
| 回复大数字 | `display-replies` | `#6A809D` | `#D1E1F2` |
| 成功文字 | `success-text` | `#2D7057` | `#A2D9C1` |
| 成功底色 | `success-bg` | `#E8F9EE` | `#233A38` |
| 警告文字 | `warning-text` | `#7A603A` | `#E3CCA9` |
| 警告底色 | `warning-bg` | `#FFF4E6` | `#3A3630` |
| 失败文字 | `danger-text` | `#7A4152` | `#E3B2BE` |
| 失败底色 | `danger-bg` | `#FFEBED` | `#3A2C37` |
| 信息文字 | `info-text` | `#584E8D` | `#C6BDEF` |
| 信息底色 | `info-bg` | `#F5EFFF` | `#303049` |
| 独立类别 · 橙 | `category-amber` | `#B98130` | `#DCAE6E` |
| 排名占比条 | `share` | `#6CBB92` | `#559579` |

## 研究预览中的跨组件使用

- **柱图和折线。** 输入柱与对应图例用 `input-fill` 和细边界；输出柱与图例用实色 `output-fill`。薄柱段不能因描边而增高。缓存经过顶边时沿相同虚线绘制较宽的 `cache-halo` 底描边。
- **文字。** 普通文字用 `text`，轴标签和说明用 `text-muted`，链接用 `link` 搭配下划线。大数字用 `display-*`，字体缩小时改用 `metric-*`。同一指标的摘要、Tooltip 与表格共用色相。
- **类别和排名。** `series-1…4` 对应绿、橙、紫、蓝。按稳定的类别 ID 分配颜色，已有用量语义的图沿用固定映射。单指标排名用同色长度表示大小。多类别超过四个时再加点形、直接标签或分面。
- **状态。** 成功、警告、信息和失败使用对应的文字与底色配对，并附状态名称。数据上升本身无需使用告警红。

## 研究预览的对比度

| 验收对象 | 浅色最低值 | 深色最低值 | 目标 |
| --- | --- | --- | --- |
| 正文、辅助文字、指标小字 / 卡片 | 4.84∶1 | 7.79∶1 | ≥ 4.5∶1 |
| 24px 以上粗体数字 / 卡片 | 3.22∶1 | 8.88∶1 | ≥ 3∶1 |
| 状态文字 / 自身底色 | 5.39∶1 | 7.13∶1 | ≥ 4.5∶1 |
| 柱顶、图例、图标 / 卡片 | 3.40∶1 | 5.99∶1 | ≥ 3∶1 |
| 缓存虚线 / 输入柱身或跨柱顶底描边 | 3.46∶1 | 4.03∶1 | ≥ 3∶1 |

按 sRGB 相对亮度计算实色配对。柱身承担填充，顶边和形状承担读高；虚线跨柱顶时保留卡面色底描边。抗锯齿边缘、其他字号或更换卡面后需按实际呈现重新核验。[WCAG 图形对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) · [WCAG 字体对比度](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
