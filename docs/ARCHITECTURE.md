# 架构

本平台是一套可在本机和局域网运行的 NocoBase 3 私有化开发环境。Studio 负责项目、Git、Runner 和开发 Agent 调度；Core 是独立业务应用；Runner 在独立 Linux 容器中执行开发任务。

```text
浏览器 / 局域网
    │
    ├─ :13000  gateway ── Studio CE
    └─ :13001  gateway ── Core App
                              │
                     PostgreSQL 16
                     ├─ studio
                     └─ core

Gitea :13002
客户分享页 :13004（经 gateway，只转发 /s/* 和 /mcp）
MinIO（仅内部网络）
Runner（Linux 容器，Node 24，Codex）
```

## 组件职责

| 组件 | 职责 |
| --- | --- |
| Studio CE | 项目、仓库、运行时、Agent 调度、Skills |
| Core | 业务应用：用户、权限、文件、知识库、Agents、项目、发布、Agent Sessions |
| PostgreSQL | Studio 与 Core 分库，复用已有数据卷 `nocobase-local_pgdata` |
| Gitea | 本地 Git 平台，仓库 `nbowner/core-app` |
| Runner | 连接 Studio 的开发执行机 |
| MinIO | Core 默认对象存储，bucket `nocobase` |
| Caddy | 把 13000/13001 转到 Studio 和 Core，并把 `/` 重定向到 `/main` |

## 隔离原则

- 开发 Agent 凭据只属于 Runner / Studio，不写入 Core。
- 业务模型由管理员在 Core 的 AI 设置中单独配置。
- 数据库、MinIO 不对外映射端口。
- 客户只访问 13004 端口，网关只转发分享页、它的下载和棱镜 MCP，其他路径一律返回 404。
- Gitea 经网关开放在 13002 端口，必须登录才能查看，不开放注册。登录使用 Core 的账号：网关先向 Core 确认身份，再把账号名用只有网关能设置的请求头交给 Gitea。
- 密钥放在 `.env` 和 `config/*.yml`，不写入源码仓库。
