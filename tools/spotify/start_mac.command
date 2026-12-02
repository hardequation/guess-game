#!/bin/bash
cd "$(dirname "$0")"
echo "=== Ссылки Spotify для Диско-телешоу ==="
python3 spotify_links.py
echo
read -p "Нажмите Enter, чтобы закрыть..."
