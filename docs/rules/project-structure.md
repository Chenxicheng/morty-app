# 功能与源码目录规约

开发新业务时，依次确定**功能归属、进程归属、UI 归档、交付检查**。当前阶段只维护框架；以下业务目录在获得业务实现授权后按需创建。

## 1. 确定进程与功能归属

| 路径                               | 职责                                     |
| ---------------------------------- | ---------------------------------------- |
| `src/main/`                        | 应用级 Electron 生命周期、窗口管理与入口 |
| `src/preload/`                     | 应用级 preload 入口                      |
| `src/renderer/src/`                | 应用级界面入口、布局与共享 UI            |
| `src/features/<feature>/`          | 按菜单页面或用户任务组织的业务功能切片   |
| `src/features/<feature>/main/`     | 该功能的主进程入口、实现和输入 schema    |
| `src/features/<feature>/preload/`  | 该功能的有限桥接                         |
| `src/features/<feature>/renderer/` | 该功能的页面、展示和交互                 |
| `src/features/<feature>/shared/`   | 该功能跨进程共享的类型或纯数据契约       |

各进程入口按需组合功能代码；同一功能的主进程、preload 和 renderer 代码按运行环境分开。只创建实际需要的目录和文件，功能或页面删除时移除其专属代码及测试。不预建通用服务层、路由、数据库或空壳 API。

目录不改变执行权限；跨进程调用仍须通过受限桥接。避免启动时无需要地加载数据或执行耗时工作；懒加载和后台处理依据实际测量决定。

新文件与目录使用英文小写连字符，Hook 文件用 `use-` 前缀；组件与类型标识符使用 PascalCase。现有 `App.tsx` 和框架约定入口保留原名，不为命名迁移无关文件。

## 2. 归档 UI

| 使用范围                 | 放置位置                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| 功能页面和私有交互       | `src/features/<feature>/renderer/`；页面直接组合当前功能内容                  |
| 当前页面私有的 UI        | 功能的 `renderer/components/`、`renderer/hooks/`、`renderer/types/`，按需创建 |
| 跨功能复用的业务交互     | `src/renderer/src/components/business/`                                       |
| 跨功能复用的通用组合控件 | `src/renderer/src/components/global/`                                         |
| shadcn／ReUI 基础组件    | `src/renderer/src/components/ui/`                                             |
| 全应用通用 Hook          | `src/renderer/src/hooks/`                                                     |
| 通用工具和第三方库配置   | `src/renderer/src/lib/`                                                       |
| 全局样式与静态资源       | `src/renderer/src/assets/`，主题维护在 `assets/main.css`                      |

只在实际存在多个调用方、需要共同维护同一行为时提取共享组件；功能依赖公共模块，依赖保持单向、无环。公共组件需要多个专属文件时，按组件名建目录，并同步 [组件索引](components/index.md)。

布局和控件按 [UI 组件选用](ui-components.md) 复用。会话详情与阅读交互按 [详情 UI](detail-ui.md) 执行。

## 3. 归档业务代码与测试

- 文件读取、JSON/JSONL 解析、用量计算和目录监听归主进程；renderer 不导入主进程实现，进程通信按 [Electron](electron.md) 执行。
- 输入 schema 与拥有该输入边界的实现就近维护；内部传递校验后的类型，边界要求见 [Security](security.md)。功能内的 `shared/` 只放不依赖 Node.js 或 Electron 运行时的共享契约。
- 业务测试集中在 `tests/<feature>/`，按功能命名并归档，命名 `*.test.ts` 或 `*.test.tsx`；不强制镜像源码目录。测试增多时按 UI、主进程或集成测试再分组；测试工具在实际需要时引入。`tests/smoke.mjs` 保留框架与进程集成冒烟检查。
- fixture 必须匿名合成；按需放在所属功能测试的 `fixtures/` 中，以用途命名，删除对应测试时清理不再使用的 fixture；不复制真实会话日志进仓库。

## 4. 交付检查

- 从用户任务能定位界面，从数据操作能定位主进程入口、实现、校验与测试。
- 移动文件后核对全部导入、类型、测试、构建入口和文档链接；旧路径无引用，清理本次产生的空目录和废弃文件。
- 保留移动代码的校验和错误处理；IPC 契约变化时同步主进程、preload 和 renderer 调用方。
- 按 [项目命令](commands.md) 与影响范围验证，并审查真实执行路径；单测不能替代进程隔离和目标系统验证。

## 文档与生成目录

| 路径                             | 职责与维护                                                                 |
| -------------------------------- | -------------------------------------------------------------------------- |
| `docs/`                          | 交接与维护说明；文件名用 kebab-case                                        |
| `docs/rules/`                    | 按主题拆分的正式规约，由根 AGENTS.md 按任务索引                            |
| `docs/rules/components/`         | 实际存在的 business／global 组件说明；按需建立同名分类，删除组件时同步清理 |
| `build/`                         | 受版本管理的打包资源                                                       |
| `out/`、`dist/`、`node_modules/` | 可再生内容，不提交；需要清理时只删除生成内容                               |

临时实验不留在源码目录；新增目录先明确职责、命名和清理方式，再创建本次实际需要的文件。
