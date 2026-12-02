# 桌面纯图标侧栏调研

研究日期 2026-12-02。采用 `sidebar-09` 的固定图标栏和主工作区布局，以及 `sidebar-16` 的共用顶栏结构。图标栏沿用 Morty 的 `--sidebar-width-icon: 3rem`。固定宽度让用户切换入口时主区保持稳定。[Morty 设计规范](../DESIGN.md)

## shadcn

| 示例         | 核对结果                                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sidebar-08` | 内嵌主区及次级导航。原版带展开按钮，侧栏使用默认的 `offcanvas` 行为。[预览](https://ui.shadcn.com/view/new-york-v4/sidebar-08) · [Base Nova 源码](https://ui.shadcn.com/r/styles/base-nova/sidebar-08.json)                           |
| `sidebar-07` | `collapsible="icon"` 和菜单项 tooltip 展示了如何收成图标。原版可通过按钮和侧栏边缘切换宽度。[预览](https://ui.shadcn.com/view/new-york-v4/sidebar-07) · [Base Nova 源码](https://ui.shadcn.com/r/styles/base-nova/sidebar-07.json)    |
| `sidebar-09` | 最左栏用 `collapsible="none"` 加固定宽度，并让图标 tooltip 始终可触发。第二栏是独立的邮件列表。[预览](https://ui.shadcn.com/view/new-york-v4/sidebar-09) · [Base Nova 源码](https://ui.shadcn.com/r/styles/base-nova/sidebar-09.json) |

## ReUI

| 示例                 | 核对结果                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@reui/c-sidebar-2`  | 免费。3rem 收起态包含当前项样式、菜单文字和 tooltip。原版带宽度切换按钮和侧栏边缘控件。[组件示例](https://reui.io/components/sidebar/c-sidebar-2) · [Base Nova 源码](https://reui.io/r/base-nova/c-sidebar-2.json) |
| Whiteboard Workspace | 桌面版使用固定的图标栏。整块安装需要 ReUI Pro 或 Ultimate 授权，适合作为视觉参考。[官方示例](https://reui.io/blocks/application/app-shell/app-shell-35)                                                            |

## 实施结论

- 左侧组合 `sidebar-09` 固定栏使用的 Sidebar、SidebarMenuButton 和 Tooltip。侧栏放置页面入口，主区和侧栏以底色和内嵌轮廓区分。[sidebar-09 源码](https://ui.shadcn.com/r/styles/base-nova/sidebar-09.json)
- 主区沿用 `sidebar-09` 的默认 SidebarInset 布局，贴合顶栏和窗口右下边缘。主区左上角使用 Morty 的面板圆角令牌。[sidebar-09 源码](https://ui.shadcn.com/r/styles/base-nova/sidebar-09.json) · [Sidebar 基础源码](https://ui.shadcn.com/r/styles/base-nova/sidebar.json)
- 顶栏按 `sidebar-16` 的结构放在侧栏和主区上方，用 Electron 的窗口控件覆盖层保留系统按钮，并用 `titlebar-area-*` 保留安全区域。[sidebar-16 源码](https://ui.shadcn.com/r/styles/base-nova/sidebar-16.json) · [Electron 标题栏](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)
- 固定栏使用 `collapsible="none"`，关闭 SidebarProvider 的 `Cmd/Ctrl+B` 展开快捷键。视口缩窄时保留图标栏和主区。[Sidebar 基础源码](https://ui.shadcn.com/r/styles/base-nova/sidebar.json)
- 通过项目的 shadcn CLI 安装 Sidebar 和 Breadcrumb。页面组合保留官方组件样式，使用 Morty 的主题和中文文案。[项目命令](rules/commands.md)
