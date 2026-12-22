# AI 配置

开发 AI 和业务 AI 分开配置，不共用模型密钥或运行权限。

## 开发 AI（Studio + Runner）

- Runner 名称：`platform-runner`
- 运行环境：Linux 容器，Node 24
- 已安装：Codex `0.179.0`、Claude Code `2.1.353`
- 当前状态：Runner 在线；Codex 与 Claude Code 均未在 Runner 内登录

要完成真实开发任务，需要在 Runner 容器内登录 Coding Agent，不要把 Windows 上的登录文件复制进 Linux 容器。

```powershell
docker exec -it nocobase-platform-runner-1 bash
codex login --device-auth
claude
```

登录后，在 Studio 的 Agent 管理中确认工具状态变为已登录，再创建 Lead Agent 并提交一次开发任务。

## 业务 AI（Core）

Core 已注册 `@nocobase/app-plugin-agents`。模型服务商、API Key、对话、工具调用和用量统计由管理员在 Core 中配置。

本阶段按你的安排留空，不读取、不复用开发 Agent 的令牌。

建议配置位置：

- Core → 系统设置 → AI
- 支持官方兼容的 OpenAI、Anthropic、Gemini、DeepSeek、Qwen 及其他 OpenAI Compatible 服务
- 密钥只放在运行配置或密钥存储中，不写入源码

未配置业务模型前，以下能力保持待验收：

- 真实对话
- Skills 执行
- 授权业务工具调用
- 知识库语义检索
- AI 调用知识库

知识库全文检索不依赖业务模型，已经单独验收。
