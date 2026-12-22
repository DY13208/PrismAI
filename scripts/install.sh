#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  echo ".env is missing. Restore it from backup before starting." >&2
  exit 1
fi
docker compose up -d --build
./scripts/health-check.sh
