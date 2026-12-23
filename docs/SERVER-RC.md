# 棱镜 AI 首版试运行

适用于全新的 Linux 服务器、Docker Compose 和同一台主机上的 HTTPS 反向代理。先用测试客户验收，安装包不含本机数据库、密钥、已上传产品或客户信息。已有服务器更新前请备份，保留原有 .env 和所有数据卷。

## 首次部署

在解压目录执行。发布包已经包含 compose.override.yml。从源码部署时，先复制部署覆盖文件。不要用单独的 `-f compose.yml` 启动，它会跳过本机端口限制。

```sh
test -f compose.override.yml || cp deploy/server.override.yml compose.override.yml
test -f .env || (umask 077 && cp .env.example .env)
```

自行编辑 `.env`。用客户可访问的 HTTPS 根地址填写 `SHARE_URL`，例如 `https://ai.example.com`，不带路径或末尾斜线。后台使用 SSH 转发时保留 `PUBLIC_HOST=127.0.0.1`，留空 `GIT_URL` 和 `COMPOSE_PROFILES`。全新安装保留“自动生成”占位符，启动脚本会替换它们。请勿照搬开发机密钥。

```sh
docker compose config --quiet
docker compose config --format json | grep -o '"host_ip": "[^"]*"'
sh scripts/start.sh --build
sh scripts/health-check.sh
docker compose ps
```

如果 Compose 不认识 `!override`，请先升级 Compose。启动前检查映射地址全部是 127.0.0.1。只将客户域名转发到本机 13004。若使用主机上的 Caddy，可将下面的站点加入现有配置并替换域名。

```caddy
ai.example.com {
    reverse_proxy 127.0.0.1:13004
}
```

管理员在自己电脑上执行 SSH 转发，再访问 http://127.0.0.1:13000。首次登录账号为 admin@core.local，密码取自服务器 .env 中的 CORE_PASSWORD。

```sh
ssh -N -L 13000:127.0.0.1:13000 -L 13001:127.0.0.1:13001 -L 13002:127.0.0.1:13002 -L 13003:127.0.0.1:13003 user@server
```

## 对外试用前

1. 核对 HTTPS 证书和客户端网络可达性。客户域名访问后台路径应返回 404，向 /guard/check 提交空 JSON 应返回 403。
2. 新建测试客户，上传 ZIP，选择所属客户，发布后签发 Key 并单独关联产品。所属客户只用于归类。
3. 从客户网络下载安装包，确认执行、停用、恢复发布及调用记录。验证 WorkBuddy 在线接入时，在授权详情展开可选的 MCP 配置。配置包含客户密钥，不要放入公开文档。
4. 检查数据库、MinIO、Gitea 和 .env 备份，并做一次隔离恢复。域名改变后请重新分发 Guard 包。
