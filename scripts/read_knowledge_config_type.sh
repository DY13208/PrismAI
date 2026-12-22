#!/bin/sh
set -eu
cd /apps/core-app
sed -n '1,100p' node_modules/@nocobase/app-plugin-knowledge/dist/server/providers/knowledge.d.ts
echo '==== VEC ===='
find node_modules -maxdepth 3 -iname '*vec*' | head
