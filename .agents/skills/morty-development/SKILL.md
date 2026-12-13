---
name: morty-development
description: 开发或修复 Morty 业务功能时，按已确认的验收场景选择测试边界，逐项实现并在隔离的 Electron 窗口验证。
---

# Morty 业务开发

1. 从需求和[词汇表](../../../GLOSSARY.md)提取可观察的结果。已有决定沿用，只有影响结果的分歧需要澄清。
2. 使用 `mattpocock-skills:tdd`。先列出每个测试边界能发现和遗漏的问题，复用已确认范围，只对新增边界征求确认。插件不可用时也按下一步逐项验证。
3. 每次只选一个行为。先在公开接口上复现失败，确认失败原因与目标一致，再做最小修改并重跑。数据源用临时文件，报表用有明确期望值的合成记录，跨进程与交互用真实 Electron 窗口。复用 [Electron 测试工具](../../../tests/support/electron.mts)。
4. 按[代码规约](../../../docs/rules/code-style.md)审查改动，同时对照验收场景检查行为。审查发现的缺陷回到上一步。
5. 按[项目命令](../../../docs/rules/commands.md)验证。涉及窗口或 IPC 时执行[开发窗口验收](../../../docs/rules/mcp-testing.md)，优先使用隔离数据。报告实际验证范围、失败与未覆盖项。
