#!/usr/bin/env bash
set -euo pipefail
umask 077
repo_dir=$(cd "$(dirname "$0")/.." && pwd)
env_file=${1:?환경 파일 경로가 필요합니다}
output_file=${2:?덤프를 저장할 경로가 필요합니다}
if [[ -n ${COMPOSE_BIN:-} ]]; then
  compose=("$COMPOSE_BIN")
else
  compose=(docker compose)
fi
compose+=(--env-file "$env_file" -f "$repo_dir/compose.prod.yaml")
mkdir -p "$(dirname "$output_file")"
if [[ -e $output_file ]]; then
  echo '기존 백업 파일은 덮어쓰지 않습니다.' >&2
  exit 1
fi
temporary_file=$(mktemp "${output_file}.XXXXXX")
trap 'rm -f "$temporary_file"' EXIT
"${compose[@]}" exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner' > "$temporary_file"
mv "$temporary_file" "$output_file"
echo "$output_file"
