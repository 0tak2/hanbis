# Vultr 단일 VPS 운영 배포

## 운영 기준

이 문서는 `~/Git/wiki/Area/HANBIS/개발일지/2026-12-10.md`의 2026-12-10~11 최초 배포 기록과 로컬 `codex/vultr-vps-deploy` 브랜치의 배포 도구를 기준으로 합니다. 기록 당시 애플리케이션 SHA는 `2d8407ef2effca598c0ed0df3b21762ff0552b27`이며, 현재 서버의 성공한 배포 SHA는 `/etc/hanbis/deployed-sha`에서 확인합니다.

| 항목 | 구성 |
| --- | --- |
| 서버 | Vultr 단일 VPS, Ubuntu 26.04.1 LTS, x86_64 |
| 자원 | RAM 약 950MiB, 루트 디스크 23GB, `/swapfile` 4GiB |
| 런타임 | Docker Engine·Buildx·Compose. 최초 배포 검증 버전은 Engine 29.10.1·Compose 5.8.1 |
| 소스·이미지 | `/opt/hanbis`의 `dev`, VPS에서 API·웹 순차 빌드 |
| 공개 서비스 | [hanbis.0tag.dev](https://hanbis.0tag.dev) |
| 이미지 CDN | [cdn.0tag.dev](https://cdn.0tag.dev), R2 `hanbis` 버킷 |
| 관리자 접속 | 관리자 기기에 설정된 SSH 별칭 `vultr-hanbis`로 root 접속 |

| 서비스 | 개수 | 연결 |
| --- | --- | --- |
| gateway | 1 | HTTP 80 → HTTPS, HTTPS 443에서 웹·API로 전달 |
| api | 2 | Docker 내부 4000, PostgreSQL·R2 접근 |
| web | 2 | Docker 내부 3000, 내부 API `http://api:4000` 조회 |
| postgres | 1 | Docker 내부 및 호스트 `127.0.0.1:5432` |
| migrate | 배포당 1회 | API와 같은 이미지로 마이그레이션·멱등 시드 후 종료 |

Nginx는 `/api`, `/api/`, `/health`를 API로, 나머지를 웹으로 전달합니다. API·웹은 호스트 포트를 공개하지 않습니다. 두 웹 복제본은 같은 이미지의 Next 빌드 ID·서버 함수 암호화 키를 사용합니다.

VM·DB·게이트웨이는 각각 하나이므로 VM 장애를 견디는 고가용성 구성은 아닙니다. 배포는 앱을 중지한 뒤 초기화·기동하므로 접속이 일시 중단됩니다. 복제본 중단·재생성 직후에도 Nginx의 DNS 갱신과 장애 감지 사이에 일시적인 5xx가 발생할 수 있습니다. 쓰기 요청은 강제로 재시도하지 않습니다.

## 배포 도구와 서버 파일

Vultr 배포 도구는 로컬 `codex/vultr-vps-deploy` 브랜치의 `50cef7c`까지 작성되었으며, 이 문서의 체크아웃에는 포함되어 있지 않습니다. 최초 배포 때 도구만 서버에 복사하고 `/opt/hanbis`는 `dev`로 유지했습니다.

| 원본 브랜치의 경로 | 서버 설치 위치 |
| --- | --- |
| `scripts/infra/bootstrap-vultr.sh` | SSH 표준입력으로 실행한 서버 준비 도구 |
| `scripts/ops/deploy-vultr.sh` | `/etc/hanbis/deploy/deploy-vultr.sh` |
| `scripts/ops/compose.vultr.yaml` | `/etc/hanbis/deploy/compose.vultr.yaml` |
| `scripts/ops/check-vultr-config.py` | `/etc/hanbis/deploy/check-vultr-config.py` |

원본은 예를 들어 `git show codex/vultr-vps-deploy:scripts/ops/deploy-vultr.sh`로 확인합니다. 이 브랜치는 로컬에만 남아 있으므로 새 clone에서 자동으로 내려받을 수 없습니다. 서버를 다시 구축하려면 먼저 원본 브랜치나 별도로 보관한 배포 도구를 확보해야 합니다. 표의 `scripts/` 경로는 당시 원본 위치이며 현재 저장소의 운영 도구 배치 기준은 `ops/`입니다.

| 서버 경로 | 내용 |
| --- | --- |
| `/opt/hanbis` | 깨끗한 `dev` 체크아웃 |
| `/root/.ssh/hanbis_deploy` | VPS 전용 읽기 전용 GitHub 배포 키 |
| `/etc/hanbis/hanbis.env` | root 소유·권한 600의 DB·관리자·R2·TLS 설정 |
| `/etc/hanbis/tls/origin.pem`, `origin.key`, `origin.csr` | Origin 인증서·서버 개인키·공개 CSR |
| `/etc/hanbis/deploy/` | Vultr 배포·설정 검사·Compose override |
| `/etc/hanbis/deployed-sha` | 마지막 배포 성공 시 기록한 전체 SHA |
| `/etc/hanbis/backups/` | 재배포 전 DB 덤프, root만 접근 |
| `/etc/hanbis/cloudflare-ips-v4`, `cloudflare-ips-v6` | 서버 준비 시 받은 Cloudflare 공식 IP 목록 |
| `/usr/local/lib/hanbis/firewall.sh` | Docker 외부 유입 제한 규칙 |
| `/etc/systemd/system/hanbis-firewall.service` | Docker 시작 후 방화벽 규칙 복구 |

기존 `ops/deploy.sh`·`ops/check-prod-config.py`·`.env.prod.example`은 GHCR 이미지와 RFC 1918 사설 IP를 사용하는 이전 배포 방식입니다. 현재 Vultr의 루프백 DB 바인딩·서버 내 빌드·설정 검사에는 서버의 도구를 사용합니다. GitHub Actions는 여전히 `dev` PR에서 빌드를 검증하고 `dev` push 후 ARM64 이미지만 GHCR에 게시합니다. x86_64 VPS는 이 이미지를 사용하지 않으며 CI가 VPS에 자동 배포하지도 않습니다.

## 서버 준비·환경·TLS

서버 준비 도구는 Ubuntu x86_64 전용입니다. `/swapfile`을 4GiB·권한 600으로 맞추고 `/etc/fstab`에 등록합니다. Docker 공식 apt 저장소에서 Engine·Buildx·Compose를 설치하고 Docker·방화벽 자동 시작을 설정합니다. 기존 서버에 다른 공개 서비스가 있다면 Cloudflare 전용 유입 정책과 충돌할 수 있습니다.

VPS에서 생성한 전용 SSH 공개키를 GitHub의 읽기 전용 Deploy key로 등록하고 `/opt/hanbis`에 `dev`를 clone합니다. 개인키는 VPS에만 보관하고 저장소의 `core.sshCommand`에 전용 키와 `IdentitiesOnly=yes`를 지정합니다.

`/etc/hanbis/hanbis.env`에는 다음 항목을 설정합니다. DB 비밀번호와 관리자 키는 각각 별도로 `openssl rand -hex 32`로 생성합니다. 실제 비밀값·개인키는 저장소나 로그에 넣지 않습니다.

```dotenv
POSTGRES_PASSWORD=<64자리 무작위 16진수>
ADMIN_API_KEY=<별도로 생성한 관리자 키>
POSTGRES_PORT=5432
SITE_HOST=hanbis.0tag.dev
TLS_CERT_PATH=/etc/hanbis/tls/origin.pem
TLS_KEY_PATH=/etc/hanbis/tls/origin.key
R2_ACCOUNT_ID=<Cloudflare 계정 ID>
R2_ACCESS_KEY_ID=<hanbis 버킷 전용 키>
R2_SECRET_ACCESS_KEY=<비밀 키>
R2_BUCKET=hanbis
CDN_BASE_URL=https://cdn.0tag.dev
```

위 블록은 값의 형식을 보여주는 예시이며 셸에서 실행하지 않습니다. `IMAGE_TAG`·`API_IMAGE`·`WEB_IMAGE`·`VM_PRIVATE_IP`는 배포 스크립트가 설정합니다.

Cloudflare DNS에서 프록시를 켠 `hanbis.0tag.dev` A 레코드로 VPS 공인 IP를 가리키고 SSL/TLS 모드는 **Full (strict)**로 설정합니다. 서버의 개인키·공개 CSR로 해당 호스트의 Origin CA 인증서를 발급해 TLS 경로에 설치합니다. 개인키는 관리자만 읽도록 제한합니다. Origin 인증서는 Cloudflare와 서버 사이의 TLS용입니다. 기록된 인증서 만료일은 2041-12-06이며 자동 갱신·만료 알림은 구성하지 않았습니다. 교체 후 gateway를 재생성하고 HTTPS를 확인합니다.

R2는 Standard `hanbis` 버킷에 `cdn.0tag.dev`를 연결하고 최소 TLS 1.2, `r2.dev` 비활성화를 사용합니다. 앱 토큰은 해당 버킷의 Object Read & Write 권한만 부여합니다. 운영자 PC에서 사전 서명 PUT을 실행하므로 토큰 IP 필터를 VPS로만 제한하지 않습니다. 현재 curl 업로드에는 브라우저용 CORS가 필요하지 않습니다. API의 R2 변수와 업로드 절차는 [루트 안내](../README.md#cloudflare-r2-설정)를 참고하세요.

## 방화벽과 DB 접속

| 포트 | 접근 범위 |
| --- | --- |
| TCP 22 | 관리자 SSH 접속 |
| TCP 80·443 | Cloudflare 공식 IPv4·IPv6 프록시 대역만 허용 |
| TCP 5432 | 호스트 루프백 `127.0.0.1`에만 게시 |
| TCP 3000·4000 | Docker 내부만 사용, 호스트에 게시하지 않음 |

UFW와 Docker `DOCKER-USER` 규칙을 함께 적용합니다. Docker 게시 포트는 UFW를 우회할 수 있으므로 UFW만으로 제한하지 않습니다. `hanbis-firewall.service`가 재부팅·Docker 재시작 후 체인을 복구합니다. Cloudflare IP 목록 갱신은 원본 서버 준비 도구를 다시 적용해 수행합니다.

DB 관리는 OCI Bastion 대신 SSH 터널을 사용합니다. 관리자 기기에서 실행합니다.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15432:127.0.0.1:5432 vultr-hanbis
```

DB 도구에서 `127.0.0.1:15432`, DB·사용자 `hanbis`, 운영 DB 비밀번호로 접속합니다. `POSTGRES_PORT`를 변경했다면 터널의 마지막 포트도 맞춥니다. PostgreSQL 자체 TLS는 구성하지 않았으며 원격 구간은 SSH 터널을 사용합니다. 작업이 끝나면 터널을 종료합니다.

## 재배포

관리자 기기에서 실행합니다. SSH 별칭은 root로 접속하도록 설정되어 있어야 합니다.

```sh
ssh vultr-hanbis 'bash /etc/hanbis/deploy/deploy-vultr.sh'
```

스크립트는 중복 실행 잠금 → 깨끗한 `dev` 체크아웃 확인 → `git pull --ff-only origin dev` → 설정 검사 → PostgreSQL·Nginx 이미지 pull → API·웹 순차 빌드 → 기존 DB 백업 → gateway·웹·API 중지 → 이전 migrate 제거 → 전체 기동·상태 확인 순서로 실행합니다. 빌드나 백업 실패 시 앱 중지 단계로 넘어가지 않습니다. 초기화 실패 시 API·웹·gateway는 기동하지 않습니다.

이미지는 `hanbis-api:<전체 SHA>`, `hanbis-web:<전체 SHA>`로 태그하고 migrate는 API 이미지를 사용합니다. Vultr override의 `pull_policy: never`로 앱 이미지를 원격에서 받지 않습니다. 기본 체크아웃 경로는 `HANBIS_REPO_DIR`, 환경 파일 경로는 첫 인수로 변경할 수 있습니다. 성공 시 `/etc/hanbis/deployed-sha`를 기록합니다. 배포 중 다른 Compose 변경·복원 작업을 실행하지 않습니다.

점검 명령은 SSH 접속 후 root 셸에서 실행합니다. 배포된 이미지와 동일한 태그·Vultr override를 사용합니다.

```sh
cd /opt/hanbis
IMAGE_TAG=$(cat /etc/hanbis/deployed-sha)
export IMAGE_TAG
export HANBIS_REPO_DIR=/opt/hanbis API_IMAGE=hanbis-api WEB_IMAGE=hanbis-web VM_PRIVATE_IP=127.0.0.1
compose() {
  docker compose --env-file /etc/hanbis/hanbis.env --project-directory /opt/hanbis \
    -f /opt/hanbis/compose.prod.yaml -f /etc/hanbis/deploy/compose.vultr.yaml "$@"
}
compose ps -a
compose logs --tail 100 migrate api web gateway
```

API·웹 각각 2개와 PostgreSQL·gateway 각각 1개가 healthy, migrate는 종료 코드 0인지 확인합니다. 실패한 배포의 실행 로그와 마지막 성공 SHA를 구분하고, 설정·이미지·마이그레이션 오류를 해결한 뒤 재배포합니다.

관리자 기기에서는 다음 응답을 확인합니다.

```sh
curl --fail-with-body https://hanbis.0tag.dev/health
curl --fail-with-body https://hanbis.0tag.dev/api/hanbis
curl -sS -o /dev/null -w '%{http_code}\n' https://hanbis.0tag.dev/
curl -sS -o /dev/null -w '%{http_code}\n' https://hanbis.0tag.dev/api/admin/hanbis
curl -sS -o /dev/null -w '%{http_code}\n' http://hanbis.0tag.dev/
```

기대값은 순서대로 200·200·200·401·308입니다. 최초 배포에서 사전 서명 PUT·CDN 바이트 일치·OG PNG 1200×630·공유 페이지 메타데이터도 검증했습니다. Python urllib 기본 클라이언트는 Cloudflare 1010으로 403이었고 curl·브라우저는 정상이었으므로, 이런 경우 origin 도달 여부도 함께 확인합니다.

## 저사양 서버 점검

RAM 약 1GB에서 API·웹 각 2개는 스왑을 사용할 수 있습니다. 빌드는 API·웹 순서로 수행하며 병렬 빌드하지 않습니다. 최초 단기 검증에서 컨테이너 메모리 합계는 약 216MiB, 스왑 사용은 약 321MiB였으나 장시간·고부하 성능을 보장하는 부하 시험은 수행하지 않았습니다.

서버에서 자원과 재시작을 확인합니다.

```sh
free -h
swapon --show --bytes
stat -c '%a %s %n' /swapfile
df -h /
docker system df
docker stats --no-stream
compose ps -q | xargs -r docker inspect --format '{{.Name}} OOMKilled={{.State.OOMKilled}} RestartCount={{.RestartCount}}'
journalctl -k --since '1 hour ago' | grep -Ei 'out of memory|oom-kill|killed process' || true
systemctl is-active docker hanbis-firewall
```

`compose`는 앞 절의 함수를 사용합니다. 스왑 파일은 4,294,967,296바이트·권한 600이며 헤더 때문에 활성 스왑 용량은 한 페이지 작습니다. Docker 로그는 서비스별 파일당 10MB·최대 3개로 순환하지만 이미지·빌드 캐시·DB 백업은 별도로 디스크 사용량을 확인해야 합니다. 이전 이미지를 정리할 때는 복구에 필요한 SHA를 먼저 보관합니다.

최초 배포에서는 재부팅 후 스왑·Docker·방화벽·복제본 자동 복구와 외부 HTTPS를 확인했습니다. 부팅 직후에는 SSH 거절·HTTPS 502가 잠시 발생했습니다. 이후 재부팅 때도 기동 완료 후 같은 항목을 확인합니다.

## 백업·복원·롤백

재배포 전 덤프는 `/etc/hanbis/backups/`에 CUSTOM 형식으로 저장합니다. 성공한 경우에만 `.partial`을 `.dump`로 바꿉니다. DB 볼륨은 유지하며 `down --volumes`는 운영에서 사용하지 않습니다. 같은 VPS의 백업만으로 VM·디스크 손실을 복구할 수 없으므로 별도 장치에도 보관합니다.

수동 백업은 앞 절의 root 셸·`compose` 함수에서 실행합니다.

```sh
umask 077
backup_file=$(mktemp /etc/hanbis/backups/hanbis-manual-XXXXXX.partial)
if compose exec -T postgres pg_dump -U hanbis -d hanbis --format=custom --no-owner > "$backup_file"; then
  mv "$backup_file" "${backup_file%.partial}.dump"
else
  rm -f "$backup_file"
  false
fi
```

복원은 먼저 별도 임시 PostgreSQL에서 검증합니다. 최초 배포의 백업 검증은 덤프 생성·목록 확인까지이며 실제 복원 훈련은 기록되어 있지 않습니다. 운영 복원 시 배포·쓰기 요청을 중지하고 현재 DB를 추가 백업한 뒤 덤프의 객체를 교체합니다. 다음 예제의 파일 이름은 실제 선택한 백업으로 바꿉니다.

```sh
compose stop gateway web api
compose exec -T postgres pg_restore -U hanbis -d hanbis \
  --clean --if-exists --no-owner --exit-on-error \
  < /etc/hanbis/backups/선택한-백업.dump
```

복원한 DB와 호환되는 이전 API·웹 이미지가 서버에 남아 있는지 확인하고, `IMAGE_TAG`를 해당 전체 SHA로 설정합니다. 소스와 Compose도 해당 버전과 호환되는지 확인한 뒤 다음을 실행합니다.

```sh
compose rm -f migrate
compose up -d --no-build --pull never --wait --wait-timeout 300
```

초기화·컨테이너·외부 응답 확인 후 선택한 `IMAGE_TAG`를 `/etc/hanbis/deployed-sha`에 기록합니다. 애플리케이션 이미지 변경만으로 DB 스키마는 되돌아가지 않습니다. 일반 `deploy-vultr.sh`는 최신 `dev`를 당겨 다시 빌드하므로 이전 SHA 롤백에 사용하지 않습니다.

## 근거와 참고

- 개발일지: `~/Git/wiki/Area/HANBIS/개발일지/2026-12-10.md`
- 상세 실행 이력: `~/Git/wiki/Area/HANBIS/개발일지/assets/2026-12-10-vultr-deploy-tool-history.md`
- 도구 원본: 로컬 `codex/vultr-vps-deploy`, 커밋 `8b9754c`·`5a0024d`·`50cef7c`
- [Cloudflare Origin CA](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/)
- [Cloudflare IP 목록](https://www.cloudflare.com/ips/)
- [Docker 게시 포트와 방화벽](https://docs.docker.com/engine/network/packet-filtering-firewalls/)
