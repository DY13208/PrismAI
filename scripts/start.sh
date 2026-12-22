#!/bin/sh
# 一键启动。首次运行会生成 .env、创建数据库和账号并构建 Core；之后只启动，不改动数据。
# --build：重新构建 Core，更新代码后使用。
set -eu
cd "$(dirname "$0")/.."
command -v docker >/dev/null 2>&1 || { echo '没有找到 Docker，请先安装：https://docs.docker.com/engine/install/' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Docker 没有运行，或当前用户没有权限使用 Docker。' >&2; exit 1; }

setting() {
  value=''
  [ ! -f .env ] || value="$(sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r')"
  printf '%s' "${value:-$2}"
}

volume="${PGDATA_VOLUME:-$(setting PGDATA_VOLUME nocobase-platform_pgdata)}"
state=new
if docker volume inspect "$volume" >/dev/null 2>&1; then state=existing; fi
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/project" node@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5 \
  node /project/deploy/setup-env.mjs /project "$state"
docker volume create "$volume" >/dev/null
docker volume create nocobase-platform_runner >/dev/null

if [ "$state" = new ]; then echo '首次启动需要下载镜像并构建，通常要十几分钟到半小时。'; fi
if [ "${1:-}" = --build ]; then docker compose build core; fi
docker compose up -d

echo '等待服务就绪…'
tries=0
until [ "$(docker compose ps core studio login gitea gateway --format '{{.Health}}' | grep -cx healthy)" = 5 ]; do
  tries=$((tries + 1))
  if [ "$tries" -ge 100 ]; then
    docker compose ps
    echo '部分服务还没有就绪。请稍后查看 docker compose ps，或运行 docker compose logs core。' >&2
    exit 1
  fi
  sleep 3
done
echo
echo "启动完成：http://$(setting PUBLIC_HOST 127.0.0.1):13000"
echo '账号 admin@core.local，初始密码是 .env 中的 CORE_PASSWORD。'
