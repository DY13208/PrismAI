#!/bin/sh
set -eu
cd /apps/core-app
find node_modules/@nocobase/drive/dist -name '*.d.ts' | head
echo '===='
grep -R "forcePathStyle\|endpoint\|accessKeyId" node_modules/@nocobase/drive/dist --include='*.d.ts' | head -40
