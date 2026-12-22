# 插件

NocoBase 3 里，依赖已安装不等于插件已启用。以 `apps/core-app/server/plugins.ts`、`client/plugins.ts` 和运行中的 `/main/api/foundation/plugins` 为准。

## Core 已注册

| 插件 | 作用 |
| --- | --- |
| authentication / authorization / users | 登录、角色权限、用户 |
| authz-default-access / sharing-rules / restriction-rules | 数据访问控制 |
| api-keys | API Key |
| database-explorer | 数据库浏览 |
| file | 文件仓库 |
| scheduler | 定时任务 |
| mail | 邮件服务，尚未配置发信提供商 |
| notification 系列 | 站内通知、推送通道 |
| i18n / config / concurrency / message-broker / foundation | 基础运行能力 |
| agents | 业务 AI：模型、对话、Skills、工具 |
| knowledge | 企业知识库 |
| projects | 项目与议题 |
| releases | 应用、版本、环境与发布 |
| agent-sessions | 浏览器中连接本机 Coding Agent |

`table-views` 与 `template-print` 为预装，未注册进运行时。`template-print` 目前只提供 Skills。

## 应用侧集成

- 知识库：`server/providers/knowledge.ts` 绑定默认空间，成员可读可提议，管理员可编辑管理。
- 项目：`server/providers/projects-access.ts` 绑定 `projectsAccessToken`。
- 发布：`server/providers/releases-access.ts` 绑定 `releasesAccessToken`；`config/core.yml` 配置本地产物磁盘。
- Agent Sessions：客户端传入 CLI 名 `core-app`。真实会话仍需要使用者在自己的电脑上登录 Coding Agent。
- 知识库索引：已注册 `defineKnowledgeConfig()`，并声明本地 `sqlite-vec` 实例。启用语义检索仍需 Embedding 模型。

## 未安装

| 插件 | 原因 |
| --- | --- |
| `@nocobase/app-plugin-approval` | 商业插件，未获得授权 |
| `@nocobase/app-plugin-lifecycle-coordination` | 商业插件，未获得授权 |
| `@nocobase/app-plugin-task-center` | 商业插件，未获得授权 |
| `@nocobase/app-plugin-demo-mode` | 演示用途，不进入本平台 |

工作流在 NocoBase 3 中主要由商业审批、生命周期和任务中心插件承担。当前开源侧可用定时任务，以及模板自带的生命周期图组件；完整审批流需要商业授权。
