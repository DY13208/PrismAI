#!/bin/sh
# 群晖已有部署：在项目根目录执行 sh start.sh
set -eu
cd "$(dirname "$0")"
die() { echo "启动中止：$*" >&2; exit 1; }
compose() { sudo docker compose -p liangce "$@"; }
[ "$(id -u)" != 0 ] || die "请用仓库所属账号执行 sh start.sh，脚本会按需调用 sudo。"
[ -f .env ] && [ -f compose.yml ] || die "缺少 .env 或 compose.yml，请检查部署目录。"
[ "$(git symbolic-ref -q HEAD)" = refs/heads/master ] || die "当前分支不是 master。"
state=$(git rev-parse --git-dir)
mkdir "$state/liangce-start.lock" 2>/dev/null || die "已有启动任务或无法写入 Git 目录。"
trap 'rmdir "$state/liangce-start.lock"' EXIT
trap 'exit 1' HUP INT TERM
for mark in MERGE_HEAD CHERRY_PICK_HEAD rebase-merge rebase-apply; do
  [ ! -e "$state/$mark" ] || die "请先完成正在进行的 Git 操作。"
done
git diff --cached --quiet || die "存在已暂存的改动，请先检查 git status。"
echo "正在检查最新版本…"
git fetch origin master
target=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor HEAD "$target" || die "分支已分叉，无法快进更新。"

routes=apps/core-app/server/routes
fix_routes() {
  [ -d "$routes" ] && [ ! -L "$routes" ] || die "路由目录异常。"
  if [ ! -w "$routes" ] || [ ! -x "$routes" ]; then
    sudo chown "$(id -u)" "$routes"
    sudo chmod u+rwx "$routes"
  fi
}

# 只识别这一次中断的快进更新。逐个核对文件，保留其他本地内容。
old=2272ae1d5463a64f27fd8ad7aee4fe65aeb64ae4
new=6464bd97ceb120bc639102953dbaaedbc0a518b8
if [ "$(git rev-parse HEAD)" = "$old" ] && ! git diff --quiet; then
  git merge-base --is-ancestor "$new" "$target" || die "无法确认中断版本。"
  files=$(git diff --name-only "$old" "$new")
  for f in $files; do
    [ -f "$f" ] && [ ! -L "$f" ] || die "文件缺失或类型异常：$f"
    actual=$(git hash-object --path="$f" "$f")
    [ "$actual" != "$(git rev-parse "$new:$f")" ] || continue
    case "$f" in
      "$routes/prism.mjs"|"$routes/prism-accounts.mjs"|"$routes/prism-share-page.mjs")
        [ "$actual" != "$(git rev-parse "$old:$f")" ] || continue ;;
    esac
    die "检测到本地修改：$f"
  done
  echo "正在恢复上次中断的更新…"
  fix_routes
  git restore --source="$new" --worktree -- "$routes/prism.mjs" "$routes/prism-accounts.mjs" "$routes/prism-share-page.mjs"
  for f in $files; do
    [ "$(git hash-object --path="$f" "$f")" = "$(git rev-parse "$new:$f")" ] || die "恢复后文件校验失败：$f"
  done
  git diff --cached --quiet || die "暂存区已改变。"
  # 仅对齐索引与分支，不覆盖工作目录。新增文件由前面的内容校验覆盖。
  git reset --mixed -q "$new"
fi
git diff --quiet || die "存在本地修改，请先检查 git status --short。"
if [ "$(git rev-parse HEAD)" != "$target" ]; then
  fix_routes
  git -c core.quotePath=false diff --name-only HEAD "$target" | while IFS= read -r file; do
    parent=$(dirname "$file")
    while [ ! -d "$parent" ]; do parent=$(dirname "$parent"); done
    [ -w "$parent" ] && [ -x "$parent" ] || die "目录不可写：$parent"
  done
  git merge --ff-only "$target"
fi
git log -1 --oneline
compose config -q
stamp="$state/liangce-deployed"
if [ "$(cat "$stamp" 2>/dev/null || true)" != "$target" ] || ! sudo docker image inspect nocobase-platform-core:local >/dev/null 2>&1; then
  echo "正在构建并启动新版本…"
  sudo chmod u+rwX,go+rX gateway gateway/portal gateway/Caddyfile gateway/serve.sh gateway/login.mjs gateway/core-front.mjs gateway/portal/apps.json gateway/portal/index.html
  compose build core
  compose up -d
  # Git 替换文件后，重新绑定网关配置和登录脚本。
  compose up -d --no-deps --force-recreate login gateway sheets-gateway
  printf '%s\n' "$target" > "$stamp"
else
  echo "版本已是最新，正在启动服务…"
  compose up -d
fi
compose ps
