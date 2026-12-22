#!/bin/sh
set -eu
cd /apps/core-app
for name in app-plugin-projects app-plugin-releases app-plugin-agent-sessions; do
  echo "$name"
  node -e "const p=require('./node_modules/@nocobase/$name/package.json'); for (const k of ['./server','./server/tokens','./shared/access','./client']) console.log(k, JSON.stringify(p.exports[k]||null))"
done
