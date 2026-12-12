#!/usr/bin/env bash
# Buka Extension Development Host (setara F5) dengan extension dari folder ini, tanpa install.
# run: npm run dev   (`npm run dev -- <folder>` untuk membuka folder tertentu; tanpa argumen = jendela kosong)
# Di WSL, `code` remote-cli tidak mendukung --extensionDevelopmentPath, jadi pakai `code` Windows (path Linux diubah otomatis oleh ekstensi Remote WSL).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
args=(--extensionDevelopmentPath="$root")
[[ -n "${1:-}" ]] && args+=("$(realpath "$1")")
if [[ -n "${WSL_DISTRO_NAME:-}" ]]; then
  wincode="$(ls -d /mnt/c/Users/*/AppData/Local/Programs/"Microsoft VS Code"/bin/code 2>/dev/null | head -1)"
  [[ -n "$wincode" ]] || { echo "[dev] VS Code Windows tidak ditemukan di /mnt/c/Users/*/AppData/Local/Programs" >&2; exit 1; }
  exec "$wincode" "${args[@]}"
fi
exec code "${args[@]}"
