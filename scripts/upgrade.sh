#!/bin/sh
# 更新：先备份，再拉取代码、重新构建并启动。
set -eu
cd "$(dirname "$0")/.."
./scripts/backup.sh
git pull --ff-only
./scripts/start.sh --build
