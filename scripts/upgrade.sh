#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
./scripts/backup.sh
docker compose pull
docker compose build core
docker compose up -d
docker compose ps
