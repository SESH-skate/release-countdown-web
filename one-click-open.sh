#!/usr/bin/env bash
cd "$(dirname "$0")"
echo ""
echo "  http://localhost:5173/ を開きます（準備後にブラウザが開きます）"
echo ""
if [[ ! -d node_modules ]]; then
  npm install || exit 1
fi
exec npm run dev
