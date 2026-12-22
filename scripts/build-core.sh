#!/bin/sh
# Builds apps/core-app into a production dist/ inside a Linux container that has the source at /src, a scratch copy at
# /work with dependencies installed, and the pnpm store at /pnpm. Avoids Windows file locks on node_modules.
set -eu
cd /work
for d in ai cli client database public scripts server; do rm -rf "$d"; cp -r "/src/$d" "$d"; done
cp /src/index.html /src/package.json /src/config.example.yml /src/tsconfig*.json /src/vite.config.ts .
mkdir -p /tmp/bin
cat > /tmp/bin/pnpm <<'EOF'
#!/bin/sh
exec node /src/node_modules/.pnpm/pnpm@11.28.5/node_modules/pnpm/bin/pnpm.cjs "$@"
EOF
chmod +x /tmp/bin/pnpm
export PATH="/tmp/bin:/work/node_modules/.bin:$PATH" npm_config_store_dir=/pnpm
rm -rf dist
node scripts/build.mjs --target "${1:-linux-x64}" --node-version 24
cp server/routes/*.mjs dist/server/routes/
echo "build finished"
