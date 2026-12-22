#!/bin/sh
set -eu
bin=/root/.local/share/nocobase-runner/current/bin/nocobase-runner
if [ ! -x "$bin" ]; then
  echo "Runner not installed. Waiting for registration." >&2
  exec sleep infinity
fi
# Dedicated PID namespace, one runner per volume. Only clean stale locks at container startup.
if [ "$$" = 1 ]; then
  for f in /root/.nocobase-runner/daemon.pid /root/.nocobase-runner/launcher.pid; do
    [ -f "$f" ] || continue
    pid=$(node -p "JSON.parse(require('fs').readFileSync(process.argv[1])).pid" "$f")
    if [ -r "/proc/$pid/cmdline" ] && grep -aq 'nocobase-runner' "/proc/$pid/cmdline"; then exit 1; fi
    mv "$f" "$f.previous"
  done
fi
exec "$bin" start --foreground
