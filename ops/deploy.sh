#!/usr/bin/env bash
set -euo pipefail
umask 077

repo_dir=$(cd "$(dirname "$0")/.." && pwd)
requested_tag=${1:?latest 또는 main 이미지의 전체 SHA가 필요합니다}
component=${2:-all}
env_file=${HANBIS_ENV_FILE:?HANBIS_ENV_FILE을 설정하세요}
nginx_config=${NGINX_CONFIG_PATH:?NGINX_CONFIG_PATH를 설정하세요}
state_dir=${HANBIS_DEPLOY_STATE_DIR:?HANBIS_DEPLOY_STATE_DIR을 설정하세요}
probe_url=${NGINX_PROBE_URL:-http://127.0.0.1:18082}
export API_IMAGE=ghcr.io/0tak2/hanbis-api
export WEB_IMAGE=ghcr.io/0tak2/hanbis-web

fail() {
  echo "$*" >&2
  exit 1
}

[[ $requested_tag == latest || $requested_tag =~ ^(main-)?[a-f0-9]{40}$ ]] || fail 'latest 또는 main 이미지의 전체 SHA만 배포할 수 있습니다.'
[[ $component == all || $component == api || $component == web ]] || fail '배포 대상은 all, api 또는 web이어야 합니다.'
[[ $env_file == /* && -f $env_file && -r $env_file ]] || fail 'HANBIS_ENV_FILE은 읽을 수 있는 절대 경로여야 합니다.'
[[ $nginx_config == /* && -f $nginx_config && ! -L $nginx_config && -r $nginx_config && -w $(dirname "$nginx_config") ]] || fail 'NGINX_CONFIG_PATH는 읽기와 원자적 교체가 가능한 일반 파일의 절대 경로여야 합니다.'
[[ $state_dir == /* ]] || fail 'HANBIS_DEPLOY_STATE_DIR은 절대 경로여야 합니다.'
mkdir -p "$state_dir"
exec 9>"$state_dir/deploy.lock"
flock -n 9 || fail '이미 배포가 실행 중입니다.'

pending=$state_dir/nginx.previous

restore_nginx() {
  local restore_file
  restore_file=$(mktemp "${nginx_config}.restore.XXXXXX") || return 1
  if ! cp -p "$pending" "$restore_file" || ! mv -f "$restore_file" "$nginx_config"; then
    rm -f "$restore_file"
    return 1
  fi
  sudo -n nginx -t && sudo -n systemctl reload nginx && rm -f "$pending"
}

if [[ -f $pending ]]; then
  echo '이전 배포가 중단되어 기존 Nginx upstream을 복구합니다.'
  restore_nginx || fail 'Nginx 복구 실패: 두 배포 슬롯을 유지합니다.'
fi

upstream_config() {
  printf 'upstream hanbis_backend {\n    server 127.0.0.1:%s;\n}\n' "$1"
}

if cmp -s "$nginx_config" <(upstream_config 18080); then
  active=blue
  candidate=green
  export SLOT_PORT=18081
elif cmp -s "$nginx_config" <(upstream_config 18081); then
  active=green
  candidate=blue
  export SLOT_PORT=18080
else
  fail 'Nginx upstream 파일이 배포 명세와 일치하지 않습니다.'
fi
sudo -n nginx -t

image_revision() {
  docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$1"
}

requested_revision() {
  local image=$1 revision
  if [[ $requested_tag == latest ]]; then
    docker pull "$image:latest" >&2 || return 1
    revision=$(image_revision "$image:latest") || return 1
  else
    revision=${requested_tag#main-}
  fi
  [[ $revision =~ ^[a-f0-9]{40}$ ]] || fail '이미지의 커밋 정보가 올바르지 않습니다.'
  git -C "$repo_dir" merge-base --is-ancestor "$revision" HEAD || fail '현재 main 이력에서 해당 커밋을 확인할 수 없습니다.'
  printf '%s\n' "$revision"
}

pull_production_image() {
  local image=$1 revision=$2
  docker pull "$image:main-$revision"
  [[ $(image_revision "$image:main-$revision") == "$revision" ]] || fail '운영 이미지의 커밋 정보가 태그와 일치하지 않습니다.'
}

active_image_revision() {
  local service=$1 image=$2 containers container details image_id image_ref first_id='' revision
  containers=$(docker ps --filter "label=com.docker.compose.project=hanbis-$active" --filter "label=com.docker.compose.service=$service" --format '{{.ID}}') || return 1
  [[ $(printf '%s\n' "$containers" | grep -c .) == 2 ]] || fail "활성 $service 복제본 두 개를 확인할 수 없습니다. 최초 배포는 all을 선택하세요."
  while IFS= read -r container; do
    details=$(docker inspect --format '{{.Image}} {{.Config.Image}}' "$container") || return 1
    read -r image_id image_ref <<< "$details"
    revision=$(image_revision "$image_id") || return 1
    [[ $revision =~ ^[a-f0-9]{40}$ && $image_ref == "$image:main-$revision" ]] || fail "활성 $service 이미지가 운영 이미지와 일치하지 않습니다."
    [[ -z $first_id || $image_id == "$first_id" ]] || fail "활성 $service 복제본의 이미지가 일치하지 않습니다."
    first_id=$image_id
  done <<< "$containers"
  docker image tag "$first_id" "$image:main-$revision" >&2 || return 1
  printf '%s\n' "$revision"
}

if [[ $component == web ]]; then
  api_revision=$(active_image_revision api "$API_IMAGE")
else
  api_revision=$(requested_revision "$API_IMAGE")
fi
if [[ $component == api ]]; then
  web_revision=$(active_image_revision web "$WEB_IMAGE")
else
  web_revision=$(requested_revision "$WEB_IMAGE")
fi
if [[ $component == all && $api_revision != "$web_revision" ]]; then
  fail 'latest API·웹 이미지 버전이 일치하지 않습니다. 게시 완료 후 재시도하세요.'
fi
if [[ $component != web ]]; then
  pull_production_image "$API_IMAGE" "$api_revision"
fi
if [[ $component != api ]]; then
  pull_production_image "$WEB_IMAGE" "$web_revision"
fi
export DEPLOY_API_REVISION=$api_revision
export DEPLOY_WEB_REVISION=$web_revision
export DEPLOY_SLOT=$candidate
export API_IMAGE_TAG=main-$api_revision
export WEB_IMAGE_TAG=main-$web_revision

shared=(docker compose --env-file "$env_file" -f "$repo_dir/compose.prod.yaml")
"${shared[@]}" config --format json | python3 "$repo_dir/ops/check-prod-config.py"
"${shared[@]}" up -d --no-recreate --wait --wait-timeout 180 postgres redis
if [[ $component != web ]]; then
  "$repo_dir/ops/backup-db.sh" "$env_file" "$state_dir/backups/hanbis-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
fi

export SLOT_CONFIG_DIR=$state_dir/$candidate
mkdir -p "$SLOT_CONFIG_DIR"
install -m 755 "$repo_dir/ops/nginx/15-resolver.envsh" "$SLOT_CONFIG_DIR/15-resolver.envsh"
install -m 644 "$repo_dir/ops/nginx/slot.conf.template" "$SLOT_CONFIG_DIR/slot.conf.template"
slot=(docker compose --env-file "$env_file" -p "hanbis-$candidate" -f "$repo_dir/ops/compose.blue-green.yaml")
"${slot[@]}" config --quiet
"${slot[@]}" pull gateway

replacement=$(mktemp "${nginx_config}.next.XXXXXX")
cp -p "$nginx_config" "$replacement"
upstream_config "$SLOT_PORT" > "$replacement"
candidate_started=false
committed=false

cleanup() {
  local status=$?
  trap - EXIT
  if [[ $committed == false ]]; then
    if [[ -f $pending ]]; then
      if restore_nginx; then
        echo '기존 Nginx upstream을 복구했습니다.' >&2
      else
        echo 'Nginx 복구 실패: 두 배포 슬롯을 유지합니다.' >&2
        rm -f "$replacement"
        exit 1
      fi
    fi
    if [[ $candidate_started == true ]]; then
      "${slot[@]}" stop gateway web api || true
    fi
  fi
  rm -f "$replacement"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ $component != web ]]; then
  "${slot[@]}" run --rm --no-deps --pull never migrate
fi
candidate_started=true
"${slot[@]}" up -d --wait --wait-timeout 180 --pull never --force-recreate api web gateway

check_http() {
  local base=$1 path headers revision
  for path in /health /; do
    if [[ $path == /health ]]; then
      revision=$api_revision
    else
      revision=$web_revision
    fi
    headers=$(curl --fail --silent --show-error --max-time 5 --dump-header - --output /dev/null "$base$path") || return 1
    headers=$(printf '%s\n' "$headers" | tr -d '\r')
    grep -Eq '^HTTP/[0-9.]+ 200( |$)' <<< "$headers" || return 1
    grep -Fxi "X-Hanbis-Revision: $revision" <<< "$headers" >/dev/null || return 1
    grep -Fxi "X-Hanbis-Slot: $candidate" <<< "$headers" >/dev/null || return 1
  done
}

check_candidate() {
  local containers container health
  containers=$("${slot[@]}" ps -a -q api web gateway) || return 1
  [[ $(printf '%s\n' "$containers" | grep -c .) == 5 ]] || return 1
  while IFS= read -r container; do
    health=$(docker inspect --format '{{.State.Running}} {{.State.Health.Status}} {{.RestartCount}}' "$container") || return 1
    [[ $health == "true healthy 0" ]] || return 1
  done <<< "$containers"
  check_http "http://127.0.0.1:$SLOT_PORT"
}

check_candidate || fail '후보 슬롯 헬스체크 실패'
echo "$candidate 슬롯 헬스체크 성공. 60초간 안정화 상태를 확인합니다."
for ((elapsed=0; elapsed<60; elapsed+=5)); do
  sleep 5
  check_candidate || fail '안정화 중 헬스체크 실패'
done

pending_temp=$(mktemp "$state_dir/nginx.previous.XXXXXX")
cp -p "$nginx_config" "$pending_temp"
mv -f "$pending_temp" "$pending"
mv -f "$replacement" "$nginx_config"
sudo -n nginx -t
sudo -n systemctl reload nginx
for ((attempt=1; attempt<=12; attempt++)); do
  if check_http "$probe_url"; then
    committed=true
    rm -f "$pending"
    echo "$candidate 슬롯으로 전환했습니다. 서버 SHA: $api_revision, 웹 SHA: $web_revision"
    exit 0
  fi
  sleep 5
done
fail 'Nginx 전환 후 헬스체크 실패'
