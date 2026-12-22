#!/bin/sh
# Creates the two Gitea accounts the platform uses. Safe to run on every start.
set -eu
run() { su-exec git gitea --config /data/gitea/conf/app.ini "$@"; }
users="$(run admin user list | awk 'NR>1 {print $2}')"
have() { printf '%s\n' "$users" | grep -qx "$1"; }

have nbowner || run admin user create --username nbowner --email git@studio.local --password "$GIT_PASSWORD" \
  --admin --must-change-password=false
if have prism-bot; then
  # Only Core signs in with this account, so it always follows .env.
  run admin user change-password --username prism-bot --password "$PRISM_GIT_PASSWORD" --must-change-password=false
else
  run admin user create --username prism-bot --email prism-bot@platform.local --password "$PRISM_GIT_PASSWORD" \
    --must-change-password=false
fi
