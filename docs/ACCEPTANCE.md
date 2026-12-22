# 验收记录

验收日期：2026-12-21。结果只记录实际跑过的检查。未配置模型或未登录 Coding Agent 的项目标为待配置。

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| Studio 访问和登录 | 通过 | `/main/api/healthz` 200；浏览器进入 Studio CE `v1.0.0-beta.102` |
| Core 访问和登录 | 通过 | `/main/api/healthz` 200；浏览器进入 Core `v3.0.0-beta.9` |
| 数据库连接 | 通过 | Studio / Core 健康，PostgreSQL healthy |
| 基础插件注册 | 通过 | Core 插件页：已启用 25，未启用 2 |
| 用户及角色权限 | 通过 | 管理员可登录；匿名 `/users` 401 |
| Git 仓库 | 通过 | `nbowner/core-app` 的 `main` 为 `113ee44`；contents API 可列出文件 |
| Runner 连接 | 通过 | `platform-runner` 在线；Codex `0.179.0`、Claude Code `2.1.353` 已安装 |
| Coding Agent 开发任务 | 待配置 | Runner 中 Codex / Claude Code 仍未登录 |
| 自动构建及测试 | 待配置 | 依赖已登录的 Coding Agent |
| 应用预览 | 待配置 | 依赖开发任务 |
| 应用独立部署 | 通过 | Core 以独立镜像运行在 13001 |
| AI 对话 | 待配置 | 业务模型由你后续配置 |
| Skills 执行 | 待配置 | 依赖业务模型或已登录 Coding Agent |
| AI 调用业务工具 | 待配置 | 依赖业务模型 |
| 知识库创建和搜索 | 通过 | API 与界面均可检索「平台验收文档」 |
| 知识库语义索引实例 | 部分完成 | `sqlite-vec` 实例 `local` 可用；索引仍关闭，等待 Embedding 模型 |
| 文件上传下载 | 通过 | 新文件写入 MinIO 默认盘，下载内容一致；界面检查显示可读写 |
| API Key 鉴权 | 通过 | 受限 Key 可读用户；越权 403；匿名 401 |
| 容器重建后数据保留 | 通过 | Core 重建后知识库文档仍可检索 |
| 备份及恢复 | 通过 | 归档文档后从备份恢复，检索结果回来 |
| 局域网访问 | 通过 | `192.168.1.22` 与 `192.168.0.204` 的 13000/13001 健康检查 200 |
| Studio 项目关联仓库 | 通过 | 项目 `Core App` 已关联 `nbowner/core-app` |
| Core 项目插件 | 通过 | 界面可见「平台验收项目」 |
| 语义检索 | 待配置 | 需要业务侧 Embedding 模型后才能重建索引 |
| 商业审批 / 生命周期 / 任务中心 | 未安装 | 需要商业授权 |

## 已知限制

- 单实例运行。多实例 Jobs 需要商业 `@nocobase/app-plugin-jobs-redis`，未安装。
- 邮件插件已注册，尚未配置发信提供商。
- 当前版本没有完整原生 MCP Server，适配方案见 `docs/MCP.md`。
- Gitea 恢复后若再次出现 `empty: true`，先停 Gitea，再核对仓库 `is_empty` 与 Git 对象是否一致。
