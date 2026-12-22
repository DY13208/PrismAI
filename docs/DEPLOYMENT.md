# 部署

安装和首次启动见 [README](../README.md)。本文说明设置、备份、换电脑和排错。

## 设置

所有设置都在根目录的 `.env`。首次启动时从 `.env.example` 生成，密码是随机的；以后的版本增加设置时，启动脚本会自动补上，不改动已有的值。

| 设置 | 说明 | 以后能否修改 |
| --- | --- | --- |
| `PUBLIC_HOST` | 浏览器访问用的地址，默认 `127.0.0.1` | 可以，重新启动生效 |
| `CORE_PASSWORD` | `admin@core.local` 的初始密码 | 在页面中修改，这里不会同步 |
| `STUDIO_PASSWORD` | `admin@studio.local` 的密码 | 先在页面中修改，再同步到这里并重新启动 |
| `GIT_PASSWORD` | Gitea 账号 `nbowner` 的初始密码 | 在 Gitea 中修改 |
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
| Gitea | http://127.0.0.1:13002，仅本机 | `nbowner` |
| 表格 | http://127.0.0.1:13003，仅本机 | 从工作台进入 |

### 局域网访问

把 `PUBLIC_HOST` 改成这台电脑的局域网 IP，例如 `192.168.1.20`，重新启动，并在防火墙中放行 13000 和 13001 端口。Gitea 和表格仍然只能在本机打开。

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

**提示端口被占用。** 需要空闲的 13000 至 13003 端口。Windows 可用 `netstat -ano | findstr :13000` 查找占用的程序。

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
