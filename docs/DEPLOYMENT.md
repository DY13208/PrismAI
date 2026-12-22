# 部署

安装和首次启动见 [README](../README.md)。本文说明设置、备份、换电脑和排错。

## 设置

所有设置都在根目录的 `.env`。首次启动时从 `.env.example` 生成，密码是随机的；以后的版本增加设置时，启动脚本会自动补上，不改动已有的值。

| 设置 | 说明 | 以后能否修改 |
| --- | --- | --- |
| `PUBLIC_HOST` | 浏览器访问用的地址，默认 `127.0.0.1` | 可以，重新启动生效 |
| `GIT_URL` | 开发人员克隆代码的地址，默认 `http://PUBLIC_HOST:13002` | 可以，重新启动生效 |
| `SHARE_URL` | 客户打开分享链接和连接棱镜 MCP（`/mcp`）的地址，默认 `http://PUBLIC_HOST:13004` | 可以，重新启动生效，已发出的旧地址会失效 |
| `CORE_PASSWORD` | `admin@core.local` 的初始密码 | 在页面中修改，这里不会同步 |
| `STUDIO_PASSWORD` | `admin@studio.local` 的密码 | 先在页面中修改，再同步到这里并重新启动 |
| `GIT_PASSWORD` | 平台管理 Gitea 用的账号 `nbowner`，日常不用它登录 | 可以，重新启动生效 |
| `COMPOSE_PROFILES` | 填 `runner` 启用 AI 执行器 | 可以，重新启动生效 |
| `MINIO_ROOT_PASSWORD`、`PRISM_GIT_PASSWORD`、`GRIST_SESSION_SECRET` | 程序之间使用 | 可以，重新启动生效 |
| `*_DB_PASSWORD`、`*_SECRET_KEY`、`POSTGRES_PASSWORD` | 创建数据库和加密数据时使用 | **不要修改** |

密码只使用字母和数字。`config/core.base.yml` 和 `config/studio.base.yml` 是不含密码的应用配置，一般不需要改。

## 访问地址

| 服务 | 地址 | 账号 |
| --- | --- | --- |
| 工作台 | http://127.0.0.1:13000 | `admin@core.local` |
| Core | http://127.0.0.1:13001/main | `admin@core.local` |
| Studio | http://127.0.0.1:13000/main | `admin@studio.local` |
| Gitea | http://127.0.0.1:13002 | 与 Core 相同的账号和密码 |
| 表格 | http://127.0.0.1:13003，仅本机 | 从工作台进入 |
| 客户分享页 | http://127.0.0.1:13004/s/… | 提取码或授权 key |

### 局域网访问

把 `PUBLIC_HOST` 改成这台电脑的局域网 IP，例如 `192.168.1.20`，重新启动，并在防火墙中放行 13000 和 13001 端口。表格仍然只能在本机打开。

### 开发人员访问代码仓库

开发人员只需要访问 Gitea，不必修改 `PUBLIC_HOST`。

1. 在 `.env` 中填写 `GIT_URL`，例如 `GIT_URL=http://192.168.1.20:13002`，重新启动。建议在路由器中为这台电脑固定 IP。
2. 在防火墙中放行 13002 端口。Windows 用管理员身份打开 PowerShell 执行：

```powershell
New-NetFirewallRule -DisplayName "棱镜代码仓库" -Direction Inbound -Protocol TCP -LocalPort 13002 -Action Allow -Profile Private -RemoteAddress LocalSubnet
```

以后使用域名时，让 HTTPS 反向代理指向 13002 端口，再把 `GIT_URL` 改成 `https://git.example.com`。平台里已有的仓库和产品会自动显示新地址；开发人员已克隆的仓库用 `git remote set-url` 修改。反向代理要传递原始的 `Host` 和 `X-Forwarded-Proto`，Nginx 示例：

```nginx
location / {
    proxy_pass http://127.0.0.1:13002;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 200m;
}
```

### 让客户打开分享链接

客户只需要访问 13004 端口，它只提供分享页、下载和棱镜 MCP，访问不到登录页和管理接口。

- **局域网内试用：** 在 `.env` 中填写 `SHARE_URL=http://192.168.1.20:13004`，重新启动，并在防火墙中放行 13004 端口。
- **发给外部客户：** 需要一个域名和 HTTPS 证书，因为客户会在页面中输入 key。让反向代理只指向 13004 端口，再设置 `SHARE_URL=https://share.example.com`。Nginx 示例：

```nginx
location / {
    proxy_pass http://127.0.0.1:13004;
    proxy_set_header Host $host;
}
```

没有固定公网 IP 时，可以用 Cloudflare Tunnel、frp 等内网穿透工具，把域名指向本机的 13004 端口。这台电脑关机后，客户就打不开链接。

连接没有加密，不要把这些端口直接开放到公网。需要从外网访问时，请使用 VPN，或在前面加一层 HTTPS 反向代理并自行调整访问地址。

## 备份和恢复

```powershell
.\scripts\backup.ps1
.\scripts\restore.ps1 .\backups\<时间戳>
```

备份保存在 `backups`，包含两个数据库、Studio、Core、Gitea、MinIO 和表格的数据，以及 `.env` 的副本 `env.txt`。备份含有密码，请放在安全的地方。

恢复会覆盖当前数据，执行前请确认目录正确。

## 换电脑

1. 在旧电脑运行备份。
2. 在新电脑克隆代码，把备份目录复制到 `backups` 下。
3. 把备份中的 `env.txt` 复制为根目录的 `.env`。**这一步要在首次启动之前完成。**
4. 运行启动命令，完成后再运行恢复命令。

2026 年 12 月 22 日之前的备份，`env.txt` 中没有数据库密码和密钥，它们在同一目录的 `core.yml` 和 `studio.yml` 中。需要把 `database.connections.main.password` 填到 `CORE_DB_PASSWORD`、`STUDIO_DB_PASSWORD`，把 `secrets.keys` 中的 `key` 填到 `CORE_SECRET_KEY`、`STUDIO_SECRET_KEY`。

## AI 执行器（可选）

Studio 中的 AI 任务需要执行器。不使用 Studio 的 AI 开发功能时可以跳过，不影响棱镜 AI。

1. 在 `.env` 中设置 `COMPOSE_PROFILES=runner`，重新启动。镜像约 4 GB。
2. 登录 Studio，在「智能体管理 → 运行环境」中添加运行环境，复制注册令牌。
3. 把令牌保存到 `runners/token`，然后执行：

```bash
docker compose cp runners/token runner:/tmp/runner.token
docker compose cp runners/register.sh runner:/tmp/register.sh
docker compose exec runner sh /tmp/register.sh
docker compose restart runner
```

## 常见问题

**镜像下载失败或很慢。** 镜像来自 Docker Hub、阿里云和 `cgr.dev`。请在 Docker Desktop 的设置中配置代理或镜像加速，然后重新运行启动命令，已下载的部分会保留。

**提示端口被占用。** 需要空闲的 13000 至 13004 端口。Windows 可用 `netstat -ano | findstr :13000` 查找占用的程序。

**提示「已有数据库，但 .env 缺少……」。** `.env` 丢失或不完整。请从备份的 `env.txt` 恢复，不要重新生成。

**忘记 `CORE_PASSWORD`。** 初始密码在 `.env` 中。如果在页面中改过，以改过的为准。

**构建时内存不足。** 在 Docker Desktop 的 Resources 中把内存调到 8 GB 以上。

**查看状态和日志。**

```bash
docker compose ps
docker compose logs --tail 100 core
```

**删除全部数据，重新安装。** 以下命令会永久删除所有数据，执行前请先备份：

```bash
docker compose --profile runner down -v
docker volume rm nocobase-platform_pgdata nocobase-platform_runner
```

然后删除 `.env`，重新运行启动命令。

## 版本

| 组件 | 版本 |
| --- | --- |
| Studio CE | `1.0.0-beta.102` |
| Core 模板 | `3.0.0-beta.9` |
| PostgreSQL | 16 |
| Gitea | NocoBase 提供的镜像 |
| MinIO | Chainguard 镜像 |

除 Core 和执行器在本机构建外，其他镜像都用 digest 固定，更新代码不会意外换版本。
