# UI 组件选用

交互控件必须复用或组合 ReUI／shadcn 组件。两者都缺少合适控件时，说明限制并确认替代方案。

1. 先查功能和共享 UI 的现有组件，复用已安装组件的 Props、组合方式和样式变体。
2. 组件不足时，优先查兼容 Base UI 的 ReUI 免费组件与示例，再查 shadcn/ui。组件选型与 API 优先用 ReUI MCP 核对，工具不可用时查官方文档、registry 或 Context7。
3. 用项目已安装的 shadcn CLI 添加所需组件，直接组合适用的官方示例，保留原有尺寸、间距和状态样式。 [组件配置](../../components.json) · [设计规范](../../DESIGN.md)
4. 布局使用 `nav`、`header`、`main`、`section` 等语义标签。表单标签与错误反馈关联到对应字段。提交时显示处理状态，失败后保留输入供修正和重试。
5. ReUI MCP 提供 `validate_usage` 时用它核对 API。实际布局与交互按 [MCP 开发窗口验收](mcp-testing.md)检查。

## 图标选用

依次查找 [Lucide Animated](https://lucide-animated.com/)、[useAnimations](https://useanimations.com/) 和 shadcn 配置的静态 Lucide 图标。前一项缺少合适图标时再查下一项，仅引入当前界面使用的依赖。
