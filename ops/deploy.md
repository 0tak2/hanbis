# 단일 VM 운영 배포

## 구성

개발 환경은 `compose.dev.yaml`의 PostgreSQL과 호스트에서 실행하는 `pnpm dev`를 사용합니다. 운영 환경은 Docker Engine과 Docker Compose v2.24 이상을 설치한 OCI A1 ARM64 Linux VM 한 대를 사용합니다. Podman Compose 1.x는 운영 기준이 아닙니다.

| 서비스 | 개수 | 연결 |
| --- | --- | --- |
| gateway | 1 | HTTP 80을 HTTPS로 리다이렉트, HTTPS 443에서 웹·API로 전달 |
| api | 2 | Docker 내부 4000, PostgreSQL·R2 접근 |
| web | 2 | Docker 내부 3000, 서버에서 API 조회 |
| postgres | 1 | Docker 내부와 VM 사설 IP의 5432 |
| redis | 1 | database 네트워크 내부 전용 |
| migrate | 배포당 1회 | 마이그레이션·멱등 시드 후 종료 |

Nginx는 `/api`, `/api/`, `/health` 요청을 API로 전달하고 나머지는 웹으로 전달합니다. 애플리케이션 API 경로는 `/api/v1/...`이며 Nginx가 요청 경로를 변경하지 않습니다. `/health`는 운영 상태 확인 경로로 유지합니다. API·웹은 호스트에 포트를 공개하지 않습니다. Nginx는 두 복제본으로 요청을 분산하고 컨테이너 DNS를 다시 조회합니다. 웹의 내부 API 요청은 `http://api:4000`을 사용합니다. 두 웹 복제본은 같은 이미지를 사용하므로 Next 빌드 ID·서버 함수 암호화 키가 같습니다. 데이터 조회는 기존 `no-store` 정책을 유지합니다.

한 VM·DB·게이트웨이를 공유하므로 VM 장애를 견디는 고가용성 구성은 아닙니다. 배포 스크립트는 기존 API·웹·Nginx를 멈춘 뒤 초기화와 기동을 수행하므로 배포 중 접속이 일시 중단됩니다.

Nginx는 요청 실패와 DNS 갱신으로 장애를 감지합니다. 복제본 중단·재생성 직후 일부 요청에 일시적인 5xx가 발생할 수 있으며 무중단을 보장하지 않습니다. 쓰기 요청을 게이트웨이에서 강제로 재시도하지 않습니다.

## 이미지 게시

GitHub Actions의 `컨테이너 검증과 게시` 워크플로는 `dev` 대상 PR에서 API·웹 이미지 빌드를 검증합니다. PR에서는 GHCR에 게시하지 않습니다. `dev`에 병합되면 빌드 검증 통과 후 다음 ARM64 이미지를 게시합니다.

```text
ghcr.io/0tak2/hanbis-api:<전체 커밋 SHA>
ghcr.io/0tak2/hanbis-web:<전체 커밋 SHA>
```

처음 게시되는 GHCR 패키지는 기본적으로 비공개입니다. 워크플로는 기존 패키지가 공개 상태이면 게시 전에 실패하고, 게시 후에도 비공개인지 확인합니다. 패키지를 수동으로 공개 전환하지 마세요. 저장소 설정에서 GitHub Actions의 패키지 쓰기가 허용되어야 합니다. GHCR 컨테이너 저장·전송은 현재 무료이며 Actions 실행 시간에는 계정별 무료량이 별도로 적용됩니다.

운영 VM에서는 `read:packages` 권한이 있는 토큰으로 로그인합니다. 토큰을 명령 인수·환경 파일·Git에 넣지 말고, 아래 명령의 표준입력으로 전달하세요.

```sh
read -r -s ghcr_token
printf '%s' "$ghcr_token" | docker login ghcr.io -u 0tak2 --password-stdin
unset ghcr_token
```

첫 명령에서 토큰을 입력하고 Enter를 누릅니다. 또는 비밀 저장소의 출력을 `docker login`의 표준입력으로 연결하세요. 이미지를 게시한 전체 커밋 SHA를 `IMAGE_TAG`에 지정합니다. `latest`는 사용하지 않습니다. 자동으로 VM에 배포하지는 않습니다.

## 운영 환경 파일과 TLS

저장소를 운영 VM에 체크아웃하고 루트에서 실행합니다. Python 3는 설정 검증에 사용합니다.

```sh
cp .env.prod.example .env.prod
chmod 600 .env.prod
openssl rand -hex 32
```

`POSTGRES_PASSWORD`와 `ADMIN_API_KEY`는 각각 별도로 생성합니다. DB 비밀번호는 연결 URL에 안전하게 넣을 수 있도록 64자리 16진수로 제한합니다. `VM_PRIVATE_IP`에는 이 VM에 실제로 할당된 사설 IPv4를 입력합니다. `SITE_HOST`는 스킴·경로 없는 호스트 이름입니다. R2 설정은 [루트 README](../README.md)의 버킷·CDN 절차를 따릅니다.

`REDIS_PASSWORD`는 PostgreSQL 비밀번호와 별도로 `openssl rand -hex 32`로 생성합니다. Redis는 `requirepass`와 AOF를 켜고 `redis_data` 볼륨에 저장합니다. 운영 Compose는 Redis 포트를 호스트에 공개하지 않으며 `database` 네트워크의 컨테이너만 접근할 수 있습니다. dev Compose는 `127.0.0.1:6379`에만 공개합니다. Redis 비밀번호를 교체하면 Redis 컨테이너를 재생성해야 새 값이 적용됩니다.

Cloudflare에서 해당 호스트를 포함하는 Origin 인증서를 발급하고 인증서와 개인키를 VM의 `/etc/hanbis/tls/` 등에 보관합니다. 개인키는 관리자만 읽을 수 있게 제한합니다. `.env.prod`의 `TLS_CERT_PATH`·`TLS_KEY_PATH`에 파일의 절대 경로를 지정합니다. 두 파일은 Nginx에 읽기 전용으로 마운트되며 없으면 기동하지 않습니다.

Cloudflare DNS 레코드는 프록시를 켜고 VM 공인 IP를 가리키게 설정합니다. SSL/TLS 모드는 **Full (strict)**를 사용합니다. Origin 인증서는 Cloudflare와 VM 사이의 TLS용이며 일반 브라우저에서 원본 IP로 직접 접속할 때는 신뢰되지 않을 수 있습니다. 인증서 교체 후 gateway를 재생성하고 HTTPS를 확인하세요.

## OCI 네트워크와 Bastion

다음 규칙을 VM에 연결된 NSG와 서브넷 보안 목록 전체에서 확인합니다. 규칙은 허용이 합산되므로 다른 보안 목록에 광범위한 5432 허용 규칙이 있으면 제거해야 합니다.

| 대상 | 허용 소스 |
| --- | --- |
| TCP 443, 필요하면 TCP 80 | Cloudflare의 공식 프록시 IP 범위 |
| TCP 5432 | 같은 VCN의 CIDR만 허용. `0.0.0.0/0`·`::/0` 허용 금지 |
| TCP 22 | SSH 관리가 필요할 때 Bastion 사설 엔드포인트 IP만 허용 |
| TCP 3000·4000 | 외부 허용 규칙을 만들지 않음 |

**사설 IP 바인딩만으로 DB의 인터넷 접근이 차단되지는 않습니다.** OCI 공인 IP는 사설 IP로 변환되어 전달되므로 OCI 보안 규칙이 필요합니다. Docker의 게시 포트는 UFW 설정을 우회할 수 있으므로 UFW만으로 DB 접근을 제한하지 마세요. Compose와 배포 스크립트는 OCI 규칙을 생성·변경하지 않습니다.

관리자 DB 접속 절차:

1. 같은 VCN에 OCI Bastion을 만들고 관리자 현재 공인 IP만 클라이언트 허용 목록에 추가합니다.
2. SSH 키의 공개키를 등록하고 **SSH 포트 포워딩 세션**을 생성합니다. 대상은 `VM_PRIVATE_IP`, 포트는 `POSTGRES_PORT`입니다. DB 접속용 세션에는 VM의 SSH 서버나 Bastion 에이전트가 필요하지 않습니다.
3. 콘솔이 제공하는 SSH 명령을 사용하고 로컬 전달 포트를 `15432`로 지정합니다. 개인키는 관리자 기기에 보관합니다.
4. DB 도구에서 `127.0.0.1:15432`, DB·사용자 `hanbis`, 운영 DB 비밀번호로 접속합니다. PostgreSQL 자체의 TLS는 구성하지 않았으며 원격 구간은 SSH 터널로 보호합니다.
5. 작업 후 SSH 터널을 닫습니다. 세션 만료·모바일 공인 IP 변경 시 세션과 허용 목록을 갱신합니다.

실제 배포 후에는 Bastion 경유 DB 연결 성공과 VCN 외부에서 5432 접속 실패를 각각 검증해야 합니다.

## 배포와 확인

네트워크 제한·인증서·GHCR 로그인을 준비한 뒤 실행합니다.

```sh
ops/deploy.sh .env.prod
docker compose --env-file .env.prod -f compose.prod.yaml ps -a
docker compose --env-file .env.prod -f compose.prod.yaml logs --tail 100 migrate api web gateway
```

스크립트는 설정 검사 → 이미지 가져오기 → 기존 DB 백업 → API·웹·게이트웨이 중지 → 이전 초기화 컨테이너 제거 → 전체 기동·상태 확인 순서로 실행합니다. PostgreSQL 데이터 볼륨은 삭제하지 않습니다. 초기화 실패 시 API·웹·게이트웨이는 기동하지 않으며, 로그를 확인해 원인을 해결한 뒤 다시 실행합니다. 동시에 여러 배포를 실행하지 마세요.

확인할 항목은 API·웹 각각 2개, PostgreSQL·게이트웨이 각각 1개, migrate 종료 코드 0입니다. `https://<SITE_HOST>/health`와 홈 화면, 키 없이 요청한 `/api/v1/admin/hanbis`의 401 응답을 확인합니다. Nginx 로그의 `upstream=`으로 두 복제본의 사용 여부를 확인할 수 있습니다. Docker 로그는 서비스별 파일당 10MB·최대 3개로 순환합니다.

## 백업·복원·롤백

```sh
ops/backup-db.sh .env.prod data/backups/hanbis-before-change.dump
```

덤프는 임시 파일에 기록한 후 완료된 파일로 이동하며 기존 파일을 덮어쓰지 않습니다. 백업에는 운영 데이터가 포함되므로 권한을 제한하고 별도 장치에도 보관하세요. 기본 저장 위치인 `data/`는 Git·이미지 빌드에서 제외됩니다. 같은 VM의 백업만으로 VM·볼륨 손실을 복구할 수는 없습니다.

복원은 먼저 별도 임시 PostgreSQL에서 검증하세요. 운영 복원이 필요하면 접속과 배포를 중지하고 현재 DB를 추가 백업한 뒤, 아래 명령으로 덤프에 포함된 객체를 교체합니다.

```sh
docker compose --env-file .env.prod -f compose.prod.yaml stop gateway web api
docker compose --env-file .env.prod -f compose.prod.yaml exec -T postgres \
  pg_restore -U hanbis -d hanbis --clean --if-exists --no-owner --exit-on-error \
  < data/backups/hanbis-before-change.dump
```

복원한 DB와 호환되는 `IMAGE_TAG`를 지정한 뒤 `ops/deploy.sh .env.prod`로 기동합니다. 애플리케이션 이미지만 이전 SHA로 되돌려도 DB 스키마는 자동으로 복구되지 않습니다. 호환되지 않는 마이그레이션이 있다면 해당 버전의 DB 백업을 복원해야 합니다. `down --volumes`는 운영에서 사용하지 마세요.

인증 설정에는 `AUTH_ACCESS_TOKEN_SECRET`, `AUTH_REFRESH_TOKEN_SECRET`, `AUTH_CHALLENGE_SECRET`, `AUTH_ISSUER`, `AUTH_AUDIENCE`, `SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`이 필요합니다. JWT·코드 서명 키는 각각 32자 이상으로 별도 생성하고 서로 다른 값을 사용합니다. Resend 계정에서 발신 도메인을 검증한 후 발급한 키와 `EMAIL_FROM` 발신 주소를 설정합니다. `SITE_URL`은 `SITE_HOST`와 같은 HTTPS origin이어야 합니다. 이메일 인증과 직접 가입 차단은 사용자 인증 API 설정을 따릅니다.

## 공식 문서

- [OCI Bastion 세션 유형](https://docs.oracle.com/en-us/iaas/Content/Bastion/Concepts/bastionoverview.htm)
- [Cloudflare Origin CA](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/)
- [Cloudflare IP 목록](https://www.cloudflare.com/ips/)
- [Docker 게시 포트와 방화벽](https://docs.docker.com/engine/network/packet-filtering-firewalls/)
- [GHCR 비공개 패키지](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
