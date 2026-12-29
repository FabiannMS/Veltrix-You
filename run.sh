#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/dashboard"

export PORT="${PORT:-3000}"

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install --no-audit --no-fund --ignore-scripts
fi

if [ ! -d "dist" ] || [ ! -f "dist-server/index.js" ]; then
  echo "Building Veltrix frontend and backend..."
  npm run build
fi

echo "Starting Veltrix on http://0.0.0.0:${PORT} (SQLite WASM via sql.js)..."
exec node dist-server/index.js
