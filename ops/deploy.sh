#!/usr/bin/env bash
set -euo pipefail
repo_dir=$(cd "$(dirname "$0")/.." && pwd)
env_file=${1:?환경 파일 경로가 필요합니다}
if [[ -n ${COMPOSE_BIN:-} ]]; then
  compose=("$COMPOSE_BIN")
else
  compose=(docker compose)
fi
compose+=(--env-file "$env_file" -f "$repo_dir/compose.prod.yaml")
"${compose[@]}" config --format json | python3 "$repo_dir/ops/check-prod-config.py"
"${compose[@]}" pull
if [[ -n $("${compose[@]}" ps --status running -q postgres) ]]; then
  "$repo_dir/ops/backup-db.sh" "$env_file" "$repo_dir/data/backups/hanbis-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
fi
"${compose[@]}" stop gateway web api
"${compose[@]}" rm -f migrate
"${compose[@]}" up -d --wait --wait-timeout 180
