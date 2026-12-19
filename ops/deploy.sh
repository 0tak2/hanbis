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
  restore_nginx || fail 'Nginx 복구 실패: 두 Compose 프로젝트를 유지합니다.'
fi

upstream_config() {
  local base=$1
  printf 'upstream hanbis_api {\n    server 127.0.0.1:%s;\n    server 127.0.0.1:%s;\n    keepalive 16;\n}\n' "$base" "$((base + 1))"
  printf 'upstream hanbis_web {\n    server 127.0.0.1:%s;\n    server 127.0.0.1:%s;\n    keepalive 16;\n}\n' "$((base + 10))" "$((base + 11))"
}

if cmp -s "$nginx_config" <(upstream_config 18100); then
  active=blue
  candidate=green
  port_base=18200
elif cmp -s "$nginx_config" <(upstream_config 18200); then
  active=green
  candidate=blue
  port_base=18100
else
  fail 'Nginx upstream 파일이 배포 명세와 일치하지 않습니다.'
fi
api_ports=("$port_base" "$((port_base + 1))")
web_ports=("$((port_base + 10))" "$((port_base + 11))")
export API_PORT=${api_ports[0]}
export API_REPLICA_PORT=${api_ports[1]}
export WEB_PORT=${web_ports[0]}
export WEB_REPLICA_PORT=${web_ports[1]}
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
  local service=$1 image=$2 replica container details image_id image_ref first_id='' revision
  for replica in "$service" "$service-replica"; do
    container=$(docker ps --filter "label=com.docker.compose.project=hanbis-$active" --filter "label=com.docker.compose.service=$replica" --format '{{.ID}}') || return 1
    [[ $(printf '%s\n' "$container" | grep -c .) == 1 ]] || fail "활성 $replica 컨테이너를 확인할 수 없습니다. 최초 배포는 all을 선택하세요."
    details=$(docker inspect --format '{{.Image}} {{.Config.Image}}' "$container") || return 1
    read -r image_id image_ref <<< "$details"
    revision=$(image_revision "$image_id") || return 1
    [[ $revision =~ ^[a-f0-9]{40}$ && $image_ref == "$image:main-$revision" ]] || fail "활성 $service 이미지가 운영 이미지와 일치하지 않습니다."
    [[ -z $first_id || $image_id == "$first_id" ]] || fail "활성 $service 복제본의 이미지가 일치하지 않습니다."
    first_id=$image_id
  done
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
export API_IMAGE_TAG=main-$api_revision
export WEB_IMAGE_TAG=main-$web_revision

api_image_id=$(docker image inspect --format '{{.Id}}' "$API_IMAGE:$API_IMAGE_TAG")
web_image_id=$(docker image inspect --format '{{.Id}}' "$WEB_IMAGE:$WEB_IMAGE_TAG")

shared=(docker compose --env-file "$env_file" -f "$repo_dir/compose.prod.yaml")
candidate_compose=(docker compose --env-file "$env_file" -p "hanbis-$candidate" -f "$repo_dir/ops/compose.blue-green.yaml")
shared_config=$("${shared[@]}" config --format json)
application_config=$("${candidate_compose[@]}" config --format json)
python3 "$repo_dir/ops/check-prod-config.py" \
  <(printf '%s\n' "$shared_config") <(printf '%s\n' "$application_config")
unset shared_config application_config
"${shared[@]}" up -d --no-recreate --wait --wait-timeout 180 postgres redis
if [[ $component != web ]]; then
  "$repo_dir/ops/backup-db.sh" "$env_file" "$state_dir/backups/hanbis-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
fi

replacement=$(mktemp "${nginx_config}.next.XXXXXX")
cp -p "$nginx_config" "$replacement"
upstream_config "$port_base" > "$replacement"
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
        echo 'Nginx 복구 실패: 두 Compose 프로젝트를 유지합니다.' >&2
        rm -f "$replacement"
        exit 1
      fi
    fi
    if [[ $candidate_started == true ]]; then
      "${candidate_compose[@]}" stop web web-replica api api-replica || true
    fi
  fi
  rm -f "$replacement"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ $component != web ]]; then
  "${candidate_compose[@]}" run --rm --no-deps --pull never migrate
fi
candidate_started=true
"${candidate_compose[@]}" up -d --wait --wait-timeout 180 --pull never --force-recreate api api-replica web web-replica

http_headers() {
  local url=$1 headers
  headers=$(curl --fail --silent --show-error --max-time 5 --dump-header - --output /dev/null "$url") || return 1
  headers=$(printf '%s\n' "$headers" | tr -d '\r')
  grep -Eq '^HTTP/[0-9.]+ 200( |$)' <<< "$headers" || return 1
  printf '%s\n' "$headers"
}

check_replicas() {
  local service=$1 image_id=$2 target=$3 path=$4 port=$5
  local replica container health address
  for replica in "$service" "$service-replica"; do
    container=$("${candidate_compose[@]}" ps -a -q "$replica") || return 1
    [[ $(printf '%s\n' "$container" | grep -c .) == 1 ]] || return 1
    health=$(docker inspect --format '{{.State.Running}} {{.State.Health.Status}} {{.RestartCount}} {{.Image}}' "$container") || return 1
    [[ $health == "true healthy 0 $image_id" ]] || return 1
    address=$(docker port "$container" "$target/tcp") || return 1
    [[ $address == "127.0.0.1:$port" ]] || return 1
    http_headers "http://$address$path" >/dev/null || return 1
    port=$((port + 1))
  done
}

check_candidate() {
  check_replicas api "$api_image_id" 4000 /health "${api_ports[0]}" &&
    check_replicas web "$web_image_id" 3000 / "${web_ports[0]}"
}

check_proxy_route() {
  local path=$1 first_port=$2 second_port=$3 headers
  headers=$(http_headers "$probe_url$path") || return 1
  grep -Fxi -e "X-Hanbis-Upstream: 127.0.0.1:$first_port" -e "X-Hanbis-Upstream: 127.0.0.1:$second_port" <<< "$headers" >/dev/null
}

check_proxy() {
  check_proxy_route /health "${api_ports[@]}" && check_proxy_route / "${web_ports[@]}"
}

check_candidate || fail '새 Compose 프로젝트 헬스체크 실패'
echo "$candidate 프로젝트 헬스체크 성공. 60초간 안정화 상태를 확인합니다."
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
  if check_proxy; then
    committed=true
    rm -f "$pending"
    echo "$candidate 프로젝트로 전환했습니다. 서버 SHA: $api_revision, 웹 SHA: $web_revision"
    exit 0
  fi
  sleep 5
done
fail 'Nginx 전환 후 헬스체크 실패'
