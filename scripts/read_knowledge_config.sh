#!/bin/sh
set -eu
cd /apps/core-app
sed -n '1,120p' node_modules/@nocobase/app-plugin-knowledge/dist/config.d.ts
echo '==== indexing settings schema ===='
