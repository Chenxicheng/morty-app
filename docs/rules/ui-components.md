# UI 组件选用

**交互控件必须使用 ReUI／shadcn 组件。禁止在应用页面中直接用原生 HTML 实现按钮、输入框、菜单、弹窗、Tooltip 等控件，禁止自建替代这些组件的交互实现。** 可组合库组件；缺少合适组件时，说明限制并确认替代方案。

1. 设计或开发 UI 前，先检查 `src/renderer/src/components/ui/`、项目组合组件和目标功能的现有 UI，阅读已安装组件的 API 与调用方式。能直接复用或组合时，不重复安装或实现。
2. 组件 API 或调用方式不清晰时，通过 ReUI MCP 或 Context7 查询，按项目安装版本明确 Props、组合方式与必要配置，不猜测接口。ReUI MCP 不可用时查官方文档，不能声称完成了未执行的工具验证。
3. 现有组件不足时，优先检索 ReUI 免费组件与示例，核对是否适用于 shadcn Base UI；无合适实现或需要补齐基础依赖时使用 shadcn/ui。Trace 使用交接确定的 Base UI 组件，ReUI 示例仅引入当前交互实际需要的部分。
4. 按当前页面需求安装，通过可用的 MCP 安装信息或官方 registry 核实组件标识，再按 [项目命令](commands.md) 使用已安装的 shadcn CLI。沿用 `components.json` 的 `base-nova` 风格、aliases 和主题，不批量安装未使用组件。
5. 页面布局使用 `nav`、`header`、`main`、`section` 等语义标签，交互由库组件承担。
6. 有官方示例时，直接组合示例源码，保留组件的尺寸、间距和状态样式。按 [设计规范](../../DESIGN.md) 复用项目主题令牌并替换示例数据和文案，移除无关操作。
7. ReUI MCP 提供 `validate_usage` 时，用它核对相关 API，再验证实际布局、键盘与刷新行为；工具结果不能替代界面验收。
