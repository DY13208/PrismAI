# MCP 适配

当前 NocoBase 3 没有完整的原生 MCP Server。Core 与 Studio 对外能力以这些入口为主：

- HTTP API：`/main/api`，文档在 `/main/api/swagger`
- API Key：请求头 `x-api-key`
- 业务 CLI：Core 应用命令 `core-app`
- Agent 工具与 Skills：由 Agents / Studio 在已授权范围内调用

本阶段不新增业务 MCP 工具。后续若要接入 WorkBuddy 或其他系统，使用独立适配层：

1. 适配层只持有单独签发的受限 API Key，不复用管理员会话或开发 Agent 令牌。
2. 把已授权的只读接口映射为 MCP tools，例如用户查询、知识库检索、项目列表。
3. 写操作单独授权，并保留幂等键与审计。
4. 适配层作为独立进程部署，不进入 Studio / Core 镜像。

在官方提供完整 MCP Server 之前，继续以原生 API 和 CLI 作为集成面。
