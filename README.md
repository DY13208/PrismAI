# PrismAI

棱镜 AI 及其运行平台：管理 AI 专家、技能、MCP 服务的版本、授权和调用记录，基于 NocoBase 3 部署在本机 Docker 中。

| 目录 | 内容 |
| --- | --- |
| `ai-console` | 棱镜 AI 的页面源码（React） |
| `apps/core-app` | Core 应用，棱镜接口在 `server/routes/prism*.mjs` |
| `config`、`gateway`、`runners` | 服务配置、网关和工作台门户、构建环境 |
| `scripts` | 安装、启停、备份、恢复和建表脚本 |
| `docs` | 说明文档，棱镜见 [docs/PRISM.md](docs/PRISM.md)，部署见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |

## 修改棱镜页面

```
cd ai-console
npm install
node build.mjs --core
node test-form.mjs
```

`apps/core-app/client/pages/prism/console.txt` 和 `apps/core-app/server/routes/prism-zip.mjs` 由构建生成，请勿手动修改。

## 不在仓库中的内容

`.env`、`config/core.yml`、`config/studio.yml`、`config/grist/Caddyfile` 和 `runners/token` 含有密码，需在每台机器上单独配置。数据库、ZIP 原包和 Gitea 数据保存在 Docker 数据卷中，请用 `scripts/backup.ps1` 备份。
