# MCP 开发窗口验收

1. 默认运行 `pnpm dev:fixture`。只有核对真实数据且已获授权时才用 `pnpm dev:mcp`。启动器使用本项目锁定的 MCP 依赖，缺少依赖时按提示安装。Electron 在回环地址自动分配调试端口，启动器核对本次窗口标识与开发地址后才交给 MCP。同一工作区一次运行一个验收实例。
2. 等待 Morty 就绪后调用项目级 `morty-devtools` 的 `list_pages`，选择本次启动的 Morty。重启后重新获取页面 ID。按[验收与工具输出](security.md#验收与工具输出)限制读取。合成窗口先核对自动断言，再用 `pnpm verify` 提示的选择器读取目标区域，截图优先使用目标元素的 `uid`。查找栏和子任务抽屉需先打开。
3. 键盘验收复用[窗口助手](../../tests/support/electron.mts)确认窗口与目标控件持有焦点后再按键。结束时关闭本次实例，确认调试端口与连接文件已释放。普通 `pnpm dev` 不开启调试端口。

修改[接入配置、启动器或相关依赖](../../.github/workflows/mcp.yml)后，确认验证计划包含 `pnpm test:mcp`。可单独运行该命令复查。它启动合成窗口，按项目配置连接并读取主导航，退出后检查连接文件和端口。运行前先关闭本工作区的手动验收窗口。

## 合成数据

| 命令 | 场景 |
| --- | --- |
| `pnpm dev:fixture` | 42 个会话，覆盖跨天、多模型、子任务、长标题、零用量失败和多页浏览 |
| `pnpm dev:fixture large` | 1,000 个会话、20,001 次调用，检查加载、搜索与翻页 |
| `pnpm dev:fixture empty` | 已有会话目录，无记录 |
| `pnpm dev:fixture invalid` | 完整行损坏，显示读取错误和重试 |

隔离入口在加载主进程前设置临时的 `home` 和 `userData`。单改 shell 的 `HOME` 无法保证 Electron 使用临时目录。合成数据与偏好仅用于本次运行。普通 `pnpm dev` 和 `pnpm start` 继续使用本机数据。
