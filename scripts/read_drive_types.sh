#!/bin/sh
set -eu
cd /apps/core-app
sed -n '1,120p' node_modules/@nocobase/drive/dist/types.d.ts
