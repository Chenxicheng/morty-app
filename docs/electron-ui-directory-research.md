# Electron 应用 UI 目录调研

调研时间：2026-12-03。以下链接固定到检查时的提交；目录位置和调用关系是事实，适用性是本项目的判断。

## GitHub Desktop：功能目录与公共 UI

- 场景：Git 仓库和分支操作。[`branches/branch-list.tsx`](https://github.com/desktop/desktop/blob/6e53d52028d2b145b3d03c9fafcbf727a0c6b839/app/src/ui/branches/branch-list.tsx) 与 `group-branches`、`no-branches` 等分支专用文件同目录，同时导入 `ui/lib` 的 Button、TextBox 和列表组件。
- 测试：[`app/test/unit/ui/branch-list-item-test.tsx`](https://github.com/desktop/desktop/blob/6e53d52028d2b145b3d03c9fafcbf727a0c6b839/app/test/unit/ui/branch-list-item-test.tsx) 从独立测试目录导入真实组件并渲染；[`group-branches-test.ts`](https://github.com/desktop/desktop/blob/6e53d52028d2b145b3d03c9fafcbf727a0c6b839/app/test/unit/group-branches-test.ts) 测试分支分组逻辑。
- 启示：功能代码就近组织、通用控件集中复用；独立测试目录是该项目的选择，并非功能目录的必要条件。

## Etcher：页面组合独立组件

- 场景：选择镜像和目标设备并烧录。[`pages/main/MainPage.tsx`](https://github.com/balena-io/etcher/blob/d7b37e4a5abfa5226c7a2d9ca83d65f0a0f21434/lib/gui/app/pages/main/MainPage.tsx) 与 [`Flash.tsx`](https://github.com/balena-io/etcher/blob/d7b37e4a5abfa5226c7a2d9ca83d65f0a0f21434/lib/gui/app/pages/main/Flash.tsx) 都导入 `components/target-selector/target-selector`；后者也导入 `progress-button`。目标选择是两个页面模块共享的业务组件，组件集中存放，并非都跟页面同目录。
- 测试：[`tests/gui/models/selection-state.spec.ts`](https://github.com/balena-io/etcher/blob/d7b37e4a5abfa5226c7a2d9ca83d65f0a0f21434/tests/gui/models/selection-state.spec.ts) 在独立目录测试真实选择状态模块；[`tests/test.e2e.ts`](https://github.com/balena-io/etcher/blob/d7b37e4a5abfa5226c7a2d9ca83d65f0a0f21434/tests/test.e2e.ts) 仅检查应用标题，不能据此推断完整烧录流程已有端到端覆盖。
- 启示：目录名为 `components` 不代表每个组件都被多个功能使用；是否共享应检查实际调用方。

## Joplin：功能内聚并就近测试

- 场景：笔记和聊天。[`ChatPanel/ChatPanel.tsx`](https://github.com/laurent22/joplin/blob/805e1a0737c6e098ff702d1f0d514c58a2bb41d8/packages/app-desktop/gui/ChatPanel/ChatPanel.tsx) 导入同目录的 `ChatHistory` 和 `ChatMessageItem`，以及上层的通用 `Button`；[`ConfigScreen/ConfigScreen.tsx`](https://github.com/laurent22/joplin/blob/805e1a0737c6e098ff702d1f0d514c58a2bb41d8/packages/app-desktop/gui/ConfigScreen/ConfigScreen.tsx) 也使用该 Button。
- 测试：[`ChatPanel.test.tsx`](https://github.com/laurent22/joplin/blob/805e1a0737c6e098ff702d1f0d514c58a2bb41d8/packages/app-desktop/gui/ChatPanel/ChatPanel.test.tsx) 与组件同目录，通过 React Testing Library 渲染，并 mock 聊天服务和消息子组件；[`ConfigScreen/controls/GlobalHotkeyInput.test.tsx`](https://github.com/laurent22/joplin/blob/805e1a0737c6e098ff702d1f0d514c58a2bb41d8/packages/app-desktop/gui/ConfigScreen/controls/GlobalHotkeyInput.test.tsx) 也与被测组件同目录。
- 启示：功能内部可同时维护组件、样式和测试，跨功能使用的控件放在上层；同目录不必然意味着组件只被一个调用方使用。

## 对本项目的取舍

[功能与源码目录规约](rules/project-structure.md) 采用功能切片、按实际调用关系共享组件、按功能集中测试，无需照搬这些项目的完整目录或引入其依赖。案例只证明具体组织方式可行，不证明某一结构普遍最优。
