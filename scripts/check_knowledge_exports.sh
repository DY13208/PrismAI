#!/bin/sh
set -eu
cd /apps/core-app
node -e "const p=require('./node_modules/@nocobase/app-plugin-knowledge/package.json'); console.log(Object.keys(p.exports||{}).join('\n'))"
echo '==== config export ===='
ls node_modules/@nocobase/app-plugin-knowledge/dist/config 2>/dev/null || ls node_modules/@nocobase/app-plugin-knowledge/dist | head
