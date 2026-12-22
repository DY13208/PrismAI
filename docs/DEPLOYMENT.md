# 部署

## 目录

```text
nocobase-platform/
├── compose.yml
├── .env
├── .env.example
├── config/
├── apps/core-app/
├── runners/
├── gateway/
├── scripts/
└── docs/
```

## 前置条件

- Windows + Docker Desktop
- 已有 PostgreSQL 数据卷 `nocobase-local_pgdata` 会被复用，不会覆盖其他业务库以外的现有服务
- `.env` 必须存在。密码和 MinIO 凭据只放在 `.env` 与 `config/*.yml`

## 启动

```powershell
.\scripts\install.ps1
.\scripts\health-check.ps1
```

Linux / Git Bash：

```bash
./scripts/install.sh
./scripts/health-check.sh
```

## 访问地址

| 服务 | 本机 | 局域网 |
| --- | --- | --- |
| Studio | http://127.0.0.1:13000/main | http://<主机局域网 IP>:13000/main |
| Core | http://127.0.0.1:13001/main | http://<主机局域网 IP>:13001/main |
| Gitea | http://127.0.0.1:13002 | 仅本机 |

Studio 管理员邮箱：`admin@studio.local`  
Core 管理员邮箱：`admin@core.local`  
密码见本机 `.env` 与对应 `config/*.yml`，不要提交到 Git。

## 版本

| 组件 | 版本 |
| --- | --- |
| Studio CE | `1.0.0-beta.102`（镜像 digest 固定） |
| Core 模板 | `3.0.0-beta.9` |
| PostgreSQL | 16（digest 固定） |
| Gitea | NocoBase 提供的镜像（digest 固定） |
| Runner | Node 24 + Codex |
| Caddy | digest 固定 |
| MinIO | Chainguard MinIO（digest 固定） |

官方 MinIO 镜像和二进制已不可用，因此改用可验证 digest 的 Chainguard 镜像。Core 默认文件盘是 MinIO 的 `nocobase` bucket；本地磁盘仍保留，用于读取切换前的旧文件。

## 日常命令

```powershell
.\scripts\start.ps1
.\scripts\stop.ps1
.\scripts\health-check.ps1
.\scripts\backup.ps1
.\scripts\restore.ps1 .\backups\<时间戳>
.\scripts\upgrade.ps1
```

升级会先备份，再拉取镜像并重建 Core。

## 备份内容

- `studio.dump` / `core.dump`
- Studio / Core / Gitea / MinIO 数据卷
- `config/studio.yml`、`config/core.yml`、`.env` 副本

恢复会覆盖当前 Studio、Core、Gitea 数据。执行前确认备份目录正确。
