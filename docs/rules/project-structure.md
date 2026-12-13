# 功能与源码目录规约

## 进程与功能

| 路径                               | 职责                                     |
| ---------------------------------- | ---------------------------------------- |
| `src/main/`                        | 应用级 Electron 生命周期、窗口管理与入口 |
| `src/preload/`                     | 应用级 preload 入口                      |
| `src/renderer/src/`                | 应用级界面入口、布局与共享 UI            |
| `src/providers/<source>/` | 主进程使用的独立数据源，负责读取、校验、关联和缓存，不依赖 Electron、界面或具体业务 |
| `src/features/<feature>/`          | 按菜单页面或用户任务组织的业务功能切片   |
| `src/features/<feature>/main/`     | 该功能的主进程入口、实现和输入 schema    |
| `src/features/<feature>/preload/`  | 该功能的有限桥接                         |
| `src/features/<feature>/renderer/` | 该功能的页面、展示和交互                 |
| `src/features/<feature>/shared/`   | 不依赖 Node.js 或 Electron 运行时的共享契约 |

跨菜单共用的业务规则按用户任务放入独立功能切片，页面私有查询保留在各自功能中。数据源按来源命名，类型与读取器就近维护，移除来源时一并清理专属实现和测试。

按当前功能需要创建目录。输入 schema 放在负责校验的实现旁。删除功能时清理专属代码和测试。移动文件时同步更新导入、构建入口和文档引用，清理空目录。

新文件与目录用英文小写连字符，Hook 文件以 `use-` 开头。保留既有入口名称。

## UI 归档

| 使用范围                 | 放置位置                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| 功能页面和私有交互       | `src/features/<feature>/renderer/`；页面直接组合当前功能内容                  |
| 当前页面私有的 UI        | 功能的 `renderer/components/`、`renderer/hooks/`、`renderer/types/`，按需创建 |
| 跨功能复用的业务交互     | `src/renderer/src/components/business/`                                       |
| 跨功能复用的通用组合控件 | `src/renderer/src/components/global/`                                         |
| shadcn／ReUI 基础组件    | `src/renderer/src/components/ui/`                                             |
| 全应用通用 Hook          | `src/renderer/src/hooks/`                                                     |
| 通用工具和第三方库配置   | `src/renderer/src/lib/`                                                       |
| 全局样式与静态资源       | `src/renderer/src/assets/`                                                    |

共享组件服务于多个实际调用方。功能依赖公共模块，保持单向、无环。公共组件需要多个专属文件时，按组件名建目录。

## 测试归档

- `tests/support/` 放分层验证入口与跨测试的 Electron 启动、隔离和窗口操作。验证日志写入系统临时目录，成功后删除，失败时保留供本机排查。开发专用入口与合成样本生成器按用途命名，使用小写连字符。只在临时目录生成数据，启动方负责退出时清理，场景移除时一并清理专用生成逻辑。
- `tests/` 顶层的工具检查使用 `*.test.ts`，覆盖项目配置对合法与违规样例的实际行为。

- 数据源测试位于 `tests/providers/<source>/`，沿用功能测试的命名与样本约定。
- 功能测试位于 `tests/<feature>/`，单测文件用 `*.test.ts` 或 `*.test.tsx`。框架冒烟检查位于 [tests/smoke.mjs](../../tests/smoke.mjs)。
- fixture 使用匿名合成数据，按需放入功能测试的 `fixtures/`，按用途命名。

## 文档与生成目录

仓库级工作流放在 `.agents/skills/<skill-name>/SKILL.md`。目录名与技能名一致，使用小写连字符，工作流退役时清理目录及任务路由。

| 路径                             | 职责与维护                                      |
| -------------------------------- | ----------------------------------------------- |
| `docs/`                          | 交接与维护说明；文件名用 kebab-case             |
| `docs/rules/`                    | 按主题拆分的正式规约，由根 AGENTS.md 按任务索引 |
| `.github/workflows/`             | 持续集成配置按检查目标命名，停用检查时同步移除 |
| `build/`                         | 受版本管理的打包资源                            |
| `out/`、`dist/`、`node_modules/` | 可再生内容，不提交；需要清理时只删除生成内容    |

临时实验放在源码目录之外。
