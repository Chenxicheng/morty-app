# Vite 与 Electron 配置研究

研究日期：2026-11-30。范围：现有 Electron 框架的构建与开发配置；本文记录研究建议及采纳状态，不是正式规约。

采纳状态：已启用 `renderer.build.minify: 'oxc'`；其他建议暂不实施。下文基线与对照实验记录的是修改前的配置。

结论：优先考虑 renderer 压缩；保留 electron-vite 已提供的默认值。别名合并属于维护优化，代码分包和 worker 等业务有实测瓶颈后再做。

## 本地基线

以已安装包为准：Electron 44.11.6、electron-vite 6.0.0、Vite 8.4.0、React 19.3.1、Tailwind CSS 4.3.5。当前 `main`、`preload` 配置为空，renderer 仅配置 `@`、React 和 Tailwind 插件；preload 尚无业务实现。来源：本地 `node_modules/*/package.json`、`electron.vite.config.ts`、`src/preload/index.ts`。

官网 electron-vite 页面仍标注 v5；涉及默认值和新配置名，已与已安装 v6.0.0 及对应 GitHub tag 源码交叉核对。[官网配置](https://electron-vite.org/config/)、[v6.0.0 配置源码](https://github.com/alex8088/electron-vite/blob/v6.0.0/src/config.ts)

## 现在值得做

### 1. renderer 开启 Oxc 压缩

候选改动仅为 `renderer.build.minify: 'oxc'`，无需新增依赖。Vite 8 的普通客户端构建默认使用 Oxc，但 electron-vite 6 明确把三个进程的 `minify` 设为 `false`，当前项目因此没有默认开启压缩。[Vite 构建配置](https://vite.dev/config/build-options#build-minify)、[electron-vite v6 默认值](https://github.com/alex8088/electron-vite/blob/v6.0.0/src/plugins/electron.ts)

本地对照实验：通过 `electron-vite.resolveConfig({}, 'build', 'production')` 读取现有配置，交给 Vite 分别构建 renderer；只覆盖 `minify` 和临时输出目录，保持源码、插件和依赖一致。

| 产物                |  当前配置 | `minify: 'oxc'` |  减少 |
| ------------------- | --------: | --------------: | ----: |
| renderer JavaScript | 565,160 B |       218,502 B | 61.3% |
| renderer CSS        |  15,936 B |        12,985 B | 18.5% |

字体资源不变。临时产物配合现有 main/preload 运行 Electron 冒烟检查，通过页面渲染、主题、本地 Geist 字体、窗口下限和进程隔离检查。

收益已经证实为前端构建产物变小；启动时间、内存、安装包大小未测，不能由字节数推断。建议保留 main/preload 的可读产物；正式采用后按项目命令完成检查和构建。

### 2. 调试时按需启用 source map

需要定位主进程 TypeScript 时使用 `pnpm exec electron-vite dev --inspect --sourcemap`；启动即暂停可改为 `--inspect-brk`。它让断点对应源码，不需要把诊断参数永久写进普通启动脚本。[electron-vite 调试文档](https://electron-vite.org/guide/debugging)

### 3. 别名维持现状，集中配置作为可选项

当前只有一个 `@`，Vite 与 `tsconfig.web.json` 的映射一致，保留即可。Vite 原生 `resolve.tsconfigPaths: true` 可读取 TypeScript 路径映射，减少重复维护，但默认关闭且有解析成本；不是运行性能优化。若采用，先验证此项目分离的 tsconfig 能被正确发现，再删除重复 alias，不必另装路径插件。[Vite 路径配置](https://vite.dev/config/shared-options#resolve-tsconfigpaths)

## 已有默认值，不必重复配置

| 已核实的 electron-vite 6 行为                                 | 对当前项目的意义                       |
| ------------------------------------------------------------- | -------------------------------------- |
| 根据 Electron 版本映射 Node/Chrome 编译目标                   | 无需照搬网页工程的多浏览器兼容目标     |
| 自动发现三个进程的标准入口并写入 `out/`                       | 当前目录已符合约定，无需再声明入口     |
| 生产 renderer 使用 `base: './'`                               | 本地文件加载无需另加相对资源路径配置   |
| renderer 关闭 module-preload polyfill；三侧关闭 gzip 大小报告 | 无需重复添加这些常见“性能优化”配置     |
| main/preload 默认外置 `dependencies`                          | 保持运行时依赖与前端打包依赖的现有分类 |

前三类构建默认值与 polyfill、压缩报告见 [v6 默认配置源码](https://github.com/alex8088/electron-vite/blob/v6.0.0/src/plugins/electron.ts)；依赖处理见 [v6 配置源码](https://github.com/alex8088/electron-vite/blob/v6.0.0/src/config.ts)和[依赖处理说明](https://electron-vite.org/guide/dependency-handling)。这些是已存在的行为，不是本次建议新增的配置。

## 业务出现后再做

| 触发条件                                 | 最小处理                                                                                         | 用户收益与边界                                                                                                                                                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| preload 开始导入第三方运行时包           | 核对产物，必要时设置 `preload.build.externalizeDeps: false`，保持可在 sandbox 中运行的单文件产物 | 避免桥接加载失败；打包不会赋予依赖 Node 权限。多 preload 入口共享代码时才考虑实验性的 `isolatedEntries`。[Electron sandbox](https://www.electronjs.org/docs/latest/tutorial/sandbox)、[隔离构建](https://electron-vite.org/guide/isolated-build) |
| Markdown、高亮或其他重功能影响首次展示   | 在功能入口使用动态 `import()`，先使用默认分包                                                    | 推迟非首屏代码加载；分包本身不会让大段文本解析变快。[Vite 动态导入](https://vite.dev/guide/features#dynamic-import)、[异步 chunk 优化](https://vite.dev/guide/features#async-chunk-loading-optimization)                                         |
| JSONL 解析实测阻塞主进程                 | 在主进程侧评估 Node worker，通过 `?modulePath` 引入 worker 入口                                  | 把重计算移出主事件循环；增加通信与生命周期管理，不预建线程池。[electron-vite worker 支持](https://electron-vite.org/guide/dev#worker-threads)                                                                                                    |
| 开发时出现反复依赖预构建或链接包解析问题 | 针对问题包设置 `optimizeDeps.include`                                                            | 改善开发等待；不降低生产包体积，不把所有依赖手工列进去。[Vite 依赖优化](https://vite.dev/config/dep-optimization-options)                                                                                                                        |

## 不建议照搬的配置

- **旧版插件与配置名**：不要重复添加 `externalizeDepsPlugin()`；v5 起已由 `build.externalizeDeps` 接管。Vite 8 使用 Rolldown/Oxc，新配置优先用 `rolldownOptions`、`oxc`，不要直接复制旧教程的 esbuild 配方。[electron-vite 依赖处理](https://electron-vite.org/guide/dependency-handling)、[Vite 8 迁移](https://vite.dev/guide/migration)
- **关闭 sandbox 解决依赖加载**：官方 quick-start 是通用演示，包含 `@electron-toolkit/utils` 等便利包，其窗口示例使用 `sandbox: false`；当前项目明确要求 sandbox，因此只参考结构和构建配置，不复制其权限设置。[quick-start 主进程](https://github.com/alex8088/quick-start/blob/master/packages/create-electron/template/react-ts/src/main/index.ts)
- **提前固定 vendor 分包和 worker 框架**：现有骨架没有对应业务负载，无法证明用户收益；先测具体功能再决定。

## GitHub 参考取舍

| 参考项目                                                                                                                                       | 解决场景                              | 本项目采用的部分                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| [alex8088/electron-vite v6.0.0](https://github.com/alex8088/electron-vite/tree/v6.0.0)                                                         | 三进程构建与 Electron 适配            | 已有依赖，直接核实真实默认值，不新增一套 Electron 构建插件         |
| [alex8088/quick-start](https://github.com/alex8088/quick-start/blob/master/packages/create-electron/template/react-ts/electron.vite.config.ts) | 通用 React + TypeScript Electron 模板 | 参考最小配置结构；其通用便利依赖与权限选择不适用于本项目的只读边界 |
| [vitejs/vite v8.4.0](https://github.com/vitejs/vite/blob/v8.4.0/packages/vite/src/node/build.ts)                                               | Web 开发与构建                        | 核实 Oxc、source map 等基础能力，再考虑 electron-vite 的覆盖值     |

研究验证范围：官方文档、对应版本源码、本地依赖及隔离构建实验。未测启动速度和双端安装器。
