#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

# 优先使用项目旁边自带的 Node（受限环境下自带的 Node 才能加载原生模块）
NODE_BIN=""
if [ -n "$NODE_BIN_OVERRIDE" ]; then
  NODE_BIN="$NODE_BIN_OVERRIDE"
elif [ -x "../.node/node-v22.14.0-darwin-arm64/bin/node" ]; then
  NODE_BIN="../.node/node-v22.14.0-darwin-arm64/bin/node"
elif command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
fi

if [ -z "$NODE_BIN" ]; then
  echo "没有找到 Node.js。请先安装 Node 20+（推荐 22）：https://nodejs.org"
  exit 1
fi

echo "Node: $($NODE_BIN -v)"

if [ ! -d node_modules ]; then
  echo "首次运行，正在安装依赖…"
  if command -v pnpm >/dev/null 2>&1; then
    pnpm install
  elif command -v npm >/dev/null 2>&1; then
    npm install
  else
    echo "没有找到 npm/pnpm，请先安装依赖：npm install"
    exit 1
  fi
fi

PORT="${PORT:-4310}"
export NEXT_TELEMETRY_DISABLED=1

echo ""
echo "  画布地址: http://127.0.0.1:${PORT}"
echo ""

exec "$NODE_BIN" node_modules/next/dist/bin/next dev -p "$PORT"