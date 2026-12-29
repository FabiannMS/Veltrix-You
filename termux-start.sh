#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="${ROOT_DIR}/dashboard"
PORT="${PORT:-3000}"
export PORT

echo "=== Veltrix (Termux / Android ARM64) ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js no está instalado. Ejecuta primero:"
  echo "  pkg update && pkg install -y nodejs-lts git"
  exit 1
fi

echo "Node.js: $(node -v)"
cd "${APP_DIR}"

if [ ! -d "node_modules/sql.js" ] || [ ! -d "node_modules/express" ]; then
  echo "Instalando dependencias sin compilación nativa ni Prisma..."
  npm install --no-audit --no-fund --ignore-scripts
fi

if [ ! -f "dist/index.html" ] || [ ! -f "dist-server/index.js" ]; then
  echo "Compilando frontend y servidor..."
  npm run build
fi

echo ""
echo "Veltrix listo (base de datos SQLite WASM en server/prisma/dev.db)"
echo "  Local (este teléfono): http://127.0.0.1:${PORT}"
echo "  Panel web / Login:     http://127.0.0.1:${PORT}/login (clave inicial: admin123)"
echo "  Chat directo:          http://127.0.0.1:${PORT}/chat"
echo "  Estado API:            http://127.0.0.1:${PORT}/api/health"
echo ""

exec node dist-server/index.js
