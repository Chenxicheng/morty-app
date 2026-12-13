# MCP 开发窗口验收

1. 确认本机 `127.0.0.1:9222` 空闲。默认用 `pnpm dev:fixture` 验收。只有任务需要核对真实数据并已获授权时，才使用 `pnpm dev:mcp`。
2. 用项目级 `morty-devtools` 的 `list_pages` 找到并选中本次启动的 Morty。同一轮界面调整复用窗口，重启后重新获取页面 ID。先核对自动断言，再用 `take_snapshot` 的 `selector` 读取目标区域，如 `[aria-label="会话翻页"]`。需要判断颜色、间距或截断时用目标元素的 `uid` 截图。跨区域问题才扩大范围。
3. 记录结果与阻塞原因，诊断信息先脱敏。关闭本次启动的开发实例，确认调试端口已释放。

## 合成数据

| 命令 | 场景 |
| --- | --- |
| `pnpm dev:fixture` | 42 个会话，覆盖跨天、多模型、子任务、长标题、零用量失败和多页浏览 |
| `pnpm dev:fixture:large` | 1,000 个会话、20,001 次调用，检查加载、搜索与翻页 |
| `pnpm dev:fixture:empty` | 已有会话目录，无记录 |
| `pnpm dev:fixture:invalid` | 完整行损坏，显示读取错误和重试 |

隔离入口在加载主进程前设置临时的 `home` 和 `userData`。单改 shell 的 `HOME` 无法保证 Electron 使用临时目录。合成数据与偏好仅用于本次运行。普通 `pnpm dev` 和 `pnpm start` 继续使用本机数据。
