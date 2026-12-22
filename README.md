# PrismAI · 棱镜 AI

管理 AI 专家、技能和 MCP 服务的版本、授权与调用记录。基于 NocoBase 3，全部运行在 Docker 中，设置集中在一个 `.env` 文件。

## 快速开始

需要 [Docker Desktop](https://www.docker.com/products/docker-desktop/)（Linux 用 Docker Engine 和 Compose 插件），建议给 Docker 至少 8 GB 内存、30 GB 磁盘空间。

**Windows**

```powershell
git clone https://github.com/DY13208/PrismAI.git
cd PrismAI
.\start.cmd
```

也可以在文件夹里直接双击 `start.cmd`。

**Linux / macOS**

```bash
git clone https://github.com/DY13208/PrismAI.git
cd PrismAI
./scripts/start.sh
```

首次启动会生成 `.env`、创建数据库和账号，并下载、构建镜像，通常要十几分钟到半小时。完成后：

1. 打开 http://127.0.0.1:13000
2. 账号 `admin@core.local`，密码是 `.env` 中的 `CORE_PASSWORD`
3. 在工作台打开「棱镜 AI」

## 日常使用

| 操作 | Windows | Linux / macOS |
| --- | --- | --- |
| 启动 | `start.cmd` | `./scripts/start.sh` |
| 停止，保留数据 | `stop.cmd` | `./scripts/stop.sh` |
| 更新，会先自动备份 | `update.cmd` | `./scripts/upgrade.sh` |
| 备份 | `.\scripts\backup.ps1` | `./scripts/backup.sh` |

修改 `.env` 后重新运行启动命令即可生效。请妥善保存 `.env`，丢失后无法读取已有数据。

局域网访问、换电脑、备份恢复和常见问题见 [部署文档](docs/DEPLOYMENT.md)。

## 目录

| 目录 | 内容 |
| --- | --- |
| `ai-console` | 棱镜 AI 的页面源码（React） |
| `apps/core-app` | Core 应用，棱镜接口在 `server/routes/prism*.mjs` |
| `config`、`gateway`、`runners` | 服务配置、网关和工作台门户、AI 执行器 |
| `deploy`、`scripts` | 首次初始化，以及启停、备份、恢复脚本 |
| `docs` | 说明文档，棱镜的功能和接口见 [docs/PRISM.md](docs/PRISM.md) |

## 修改棱镜页面

需要 Node.js 22 或更高版本。

```
cd ai-console
npm install
node build.mjs --core
node test-form.mjs
```

然后在项目根目录运行 `.\start.cmd -Build`（Linux：`./scripts/start.sh --build`），重新构建并上线。

`apps/core-app/client/pages/prism/console.txt` 和 `apps/core-app/server/routes/prism-zip.mjs` 由构建生成，请勿手动修改。
