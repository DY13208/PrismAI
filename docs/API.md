# API

Studio 与 Core 都使用 `/main/api` 前缀。完整接口以运行中的 OpenAPI 为准：

- Studio：http://127.0.0.1:13000/main/api/swagger
- Core：http://127.0.0.1:13001/main/api/swagger

登录后的写操作需要 `Authorization: Bearer <session>` 或 `x-api-key`，并带 `Idempotency-Key`。

## 健康检查

- `GET /main/api/healthz`

## 认证

- `POST /main/api/auth/sign-in/email`

匿名访问业务接口返回 401。

## Core 常用接口

| 能力 | 路径 |
| --- | --- |
| 插件清单 | `GET /main/api/foundation/plugins` |
| 用户 | `GET /main/api/users` |
| 知识空间 | `GET /main/api/knowledge/spaces?scope=default&scopeId=` |
| 知识检索 | `GET /main/api/knowledge/search?q=` |
| 知识文件上传 | `POST /main/api/knowledge/docs/upload` |
| 知识文件下载 | `GET /main/api/knowledge/docs/{id}/file` |
| API Key | `POST /main/api/apiKeys` |
| 项目 | `GET /main/api/projects` |
| 发布 | `GET /main/api/releases/me` |

API Key 使用请求头 `x-api-key`。受限 Key 只能访问授权范围内的动作；用 API Key 再创建 Key 会被拒绝。

## Studio 常用接口

| 能力 | 路径 |
| --- | --- |
| 项目 | `GET /main/api/projects` |
| 创建项目并关联仓库 | `POST /main/api/projectSetups` |
| Git 连接 | `GET /main/api/git/connections` |
| Runner | `GET /main/api/agents/runners` |
| Skills | `GET /main/api/agents/skills` |

## MCP

当前版本以原生 HTTP API、API Key 和业务 CLI 为主。后续若要接入 WorkBuddy 或其他系统，可在独立适配层把已授权的 Core / Studio API 转成 MCP 工具。本阶段不新增业务 MCP 工具。

业务 CLI 位于 Core 应用：`core-app`。适配方案见 `docs/MCP.md`。
