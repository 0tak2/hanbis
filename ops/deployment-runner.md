# 운영 배포 러너 명세

## 빌드 및 배포 워크플로우

`containers.yaml`은 `dev`, `main` 대상 PR의 컨테이너를 검증합니다. 두 브랜치에 커밋이 push되면 API와 웹을 GHCR에 `linux/amd64`, `linux/arm64` 이미지로 게시합니다. 기존 비공개 이미지 패키지와 접근 권한을 사용합니다.

| 브랜치 | 커밋 태그 | 최신 태그 |
| --- | --- | --- |
| `dev` | `dev-<전체 SHA>` | `dev-latest` |
| `main` | `main-<전체 SHA>` | `latest` |

API·웹의 커밋 태그 게시가 모두 성공하고 해당 커밋이 브랜치의 최신 커밋일 때 최신 태그를 갱신합니다. 두 최신 태그를 동시에 갱신할 수 없으므로 전체 배포에서 두 이미지의 OCI revision 라벨이 같은지 확인하고 운영 커밋 태그로 다시 pull합니다. 기존에 게시한 접두사 없는 개발 SHA는 운영 배포 대상에서 제외합니다.

`deploy.yaml`은 `main`에서 수동 실행합니다. Actions의 **운영 수동 배포**에서 `main`을 선택하고 `component`에서 `all`(서버와 웹), `api`(서버), `web`(웹)을 선택합니다. `image_tag`에 `latest`, 40자리 커밋 SHA 또는 `main-<전체 SHA>`를 입력합니다. 선택한 이미지의 SHA가 현재 `main` 이력에 포함돼야 배포됩니다. `all`은 같은 SHA의 두 이미지를 사용하고, `api` 또는 `web`은 현재 트래픽을 받는 Compose 프로젝트에서 다른 서비스의 실제 이미지 ID를 확인해 새 프로젝트에 사용합니다. 최초 배포에는 기존 프로젝트가 없으므로 `all`을 선택합니다. CLI에서도 실행할 수 있습니다.

```sh
gh workflow run deploy.yaml --ref main -f component=api -f image_tag=latest
```

수동 실행을 위해 워크플로우 파일을 기본 브랜치에도 반영해야 합니다. 첫 운영 이미지 게시 및 배포 워크플로우 실행은 이 변경을 `main`까지 병합한 뒤 가능합니다.

## Self-hosted runner

| 항목 | 명세 |
| --- | --- |
| 러너 종류 | GitHub Actions repository self-hosted runner |
| 라벨 | `self-hosted`, `linux`, `hanbis-production` |
| OS | Linux x86_64 또는 ARM64, systemd, Bash, Python 3, curl, flock, GNU coreutils |
| 컨테이너 런타임 | Docker Engine 및 Docker Compose v2 이상 (`up --wait`, `run --pull` 지원) |
| 배포 대상 | 동일 호스트의 Docker 데몬과 Nginx 서비스 |
| 네트워크 | GitHub Actions·GHCR·컨테이너 레지스트리 접근, 호스트 루프백 연결 |
| 계정 | 전용 배포 계정, Docker 실행 권한, 환경 파일 읽기, 상태 디렉터리 및 지정 Nginx upstream 파일 교체 권한 |
| 용량 | 두 Compose 프로젝트에서 API·웹 각 2개를 동시에 실행하고 호스트 Nginx·DB·Redis·백업을 유지할 수 있는 CPU·메모리·디스크 |

저장소의 Settings → Actions → Runners에서 공식 등록 명령을 발급하고 전용 계정으로 `config.sh`에 `--labels hanbis-production`을 추가해 등록합니다. 러너 서비스는 해당 계정으로 실행합니다. GHCR 인증은 워크플로우의 `GITHUB_TOKEN`으로 수행하며 `packages: read` 권한과 패키지 Actions 접근 권한이 필요합니다. Docker 인증 정보는 해당 작업의 임시 디렉터리에 보관하고 작업 종료 시 삭제합니다.

공개 저장소에서 self-hosted runner를 사용하면 외부 PR의 워크플로우가 호스트 코드를 실행할 수 있습니다. `main`·`dev`를 보호하고 Settings → Actions → General에서 모든 외부 기여자의 워크플로우 실행에 승인이 필요한 정책을 설정합니다. PR 승인 전 워크플로우 변경 내용을 검토하며 PR 빌드는 GitHub-hosted runner에서만 실행합니다. `production` 환경을 만들고 배포 브랜치를 `main`으로 제한합니다. 공개 저장소에 직접 등록하는 러너는 Docker 권한과 운영 환경 파일에 접근하므로 신뢰할 수 있는 워크플로우만 실행해야 합니다. GitHub는 공개 저장소의 self-hosted runner 사용을 권장하지 않습니다. [GitHub 보안 지침](https://docs.github.com/en/actions/reference/security/secure-use#hardening-for-self-hosted-runners)을 참고하세요.

### 러너 서비스 환경변수

환경변수는 호스트의 러너 systemd 서비스 drop-in에서 `EnvironmentFile=/etc/hanbis/runner.env`로 지정합니다. 다음 내용을 운영자가 지정한 환경 파일에 넣고 `systemctl daemon-reload` 후 러너 서비스를 재시작합니다.

```dotenv
HANBIS_ENV_FILE=/etc/hanbis/hanbis.env
HANBIS_DEPLOY_STATE_DIR=/var/lib/hanbis-deploy
NGINX_CONFIG_PATH=/etc/nginx/hanbis/upstream.conf
NGINX_PROBE_URL=http://127.0.0.1:18082
```

| 변수 | 역할 |
| --- | --- |
| `HANBIS_ENV_FILE` | `.env.prod.example`에 맞춘 운영 환경 파일. 비밀값은 호스트에 저장 |
| `HANBIS_DEPLOY_STATE_DIR` | 배포 잠금, Nginx 복구용 파일, DB 덤프의 영속 경로 |
| `NGINX_CONFIG_PATH` | 러너가 직접 원자적으로 교체할 upstream 설정 파일의 절대 경로. 파일과 상위 디렉터리에 쓰기 권한 필요 |
| `NGINX_PROBE_URL` | 호스트 Nginx의 로컬 전환 확인 주소. 기본값 `http://127.0.0.1:18082` |

`sudo -n nginx -t`, `sudo -n systemctl reload nginx`만 비대화형으로 수행할 권한을 부여합니다. 설치 경로에 맞춰 sudoers에 정확한 명령을 지정합니다. 러너는 전체 Nginx 설정 디렉터리나 TLS 개인키를 수정할 권한이 필요하지 않습니다. upstream 전용 하위 디렉터리와 환경·상태 디렉터리만 배포 계정에 필요한 권한을 부여합니다.

## 호스트 Nginx와 컨테이너

호스트 Nginx 서비스 하나가 80·443에서 외부 요청을 받고 API·웹 컨테이너의 루프백 게시 포트로 직접 전달합니다. `compose.prod.yaml`은 PostgreSQL과 Redis만 관리하고, 두 애플리케이션 프로젝트는 기존 DB 볼륨과 `hanbis-prod_database` 네트워크를 공유합니다.

| Compose 프로젝트 | API 복제본 2개 | 웹 복제본 2개 |
| --- | --- | --- |
| `hanbis-blue` | `127.0.0.1:18100–18101` | `127.0.0.1:18110–18111` |
| `hanbis-green` | `127.0.0.1:18200–18201` | `127.0.0.1:18210–18211` |

각 프로젝트는 `api`, `api-replica`, `web`, `web-replica` 서비스를 사용하고 각 서비스에 고정 포트를 할당합니다. 배포 스크립트는 실제 게시 포트와 이미지 ID를 확인합니다. 웹의 서버 사이드 API 요청은 같은 Compose 프로젝트의 `http://api:4000`으로 전달됩니다.

`nginx/host.conf.example`을 참고해 호스트 Nginx의 HTTP 컨텍스트에 upstream 파일을 include하고 서비스 도메인과 TLS 인증서 경로를 설정합니다. `SITE_HOST`는 애플리케이션 환경 파일에도 같은 도메인으로 지정합니다. Nginx는 `/health`, `/api`, `/api/`를 API upstream에 전달하고 나머지 요청을 웹 upstream에 전달합니다. 루프백 18082 포트에서는 전환 검증용 실제 upstream 주소를 응답 헤더에 추가합니다.

upstream 파일은 아래 형식으로 초기화합니다. 최초 배포에서는 예시처럼 blue를 지정하면 green을 기동합니다.

```nginx
upstream hanbis_api {
    server 127.0.0.1:18100;
    server 127.0.0.1:18101;
    keepalive 16;
}
upstream hanbis_web {
    server 127.0.0.1:18110;
    server 127.0.0.1:18111;
    keepalive 16;
}
```

기존 단일 Compose의 Nginx 컨테이너가 80·443을 점유한 서버에서는 호스트 Nginx 설치와 최초 이관을 별도 운영 작업으로 수행합니다. 기존 PostgreSQL·Redis 프로젝트명과 데이터 볼륨을 확인합니다. 호스트 Nginx 설정·TLS·upstream 파일과 러너를 준비하고 기존 `hanbis-prod` 프로젝트의 `gateway` 컨테이너만 정지한 뒤 호스트 Nginx를 기동합니다. 첫 운영 배포가 성공하면 기존 `hanbis-prod`의 `api`, `web` 컨테이너를 정지합니다. 기존 Compose에서 제거된 서비스 컨테이너는 `docker ps --filter label=com.docker.compose.project=hanbis-prod`로 식별합니다. 데이터 볼륨을 삭제하지 않습니다. 최초 이관에는 일시적인 서비스 중단이 발생할 수 있습니다. 이후 배포에서는 API·웹 컨테이너만 재생성합니다.

## 배포 순서

1. 러너에서 배포 잠금을 획득하고 현재 두 upstream의 포트 구성으로 활성 및 비활성 Compose 프로젝트를 확인합니다.
2. 요청한 운영 이미지를 pull하고 SHA를 확인합니다. 전체 배포는 두 이미지의 SHA 일치를 확인하고, 개별 배포는 현재 운영 중인 다른 서비스 이미지와 조합합니다. PostgreSQL·Redis를 확인합니다.
3. 서버 또는 전체 배포에서는 PostgreSQL 덤프 저장 후 후보 서버 이미지로 마이그레이션과 시드를 적용합니다. 웹만 배포할 때는 DB 마이그레이션과 백업을 건너뜁니다. 롤아웃 중 이전 API도 공유 DB에 접근하므로 이전 버전과 호환되는 확장형 스키마 변경을 먼저 적용해야 합니다.
4. 비활성 프로젝트의 API·웹 각 2개를 기동합니다. 컨테이너 4개의 실행·헬스 상태, 재시작 횟수, 이미지 ID, 실제 게시 포트를 확인합니다. API 각 복제본의 `/health`와 웹 각 복제본의 `/`에 직접 요청해 HTTP 200을 확인합니다.
5. 최초 헬스체크 성공 후 60초간 5초 간격으로 컨테이너와 HTTP 상태를 반복 확인합니다.
6. 기존 upstream 설정을 복구 파일로 저장하고 같은 디렉터리 내 파일을 원자적으로 교체합니다. Nginx 설정 검사(`nginx -t`)와 reload를 실행한 뒤 로컬 Nginx를 경유한 `/health`와 `/` 응답의 실제 upstream 포트가 각각 새 API·웹 포트 범위에 속하는지 확인합니다.
7. 실패 시 기존 설정을 복구·reload하고 비활성 프로젝트에서 새로 기동한 API·웹만 정지합니다. 강제 중단으로 복구 파일이 남으면 다음 실행 시 기존 설정을 먼저 복구합니다. DB 마이그레이션은 자동 롤백하지 않습니다.

성공 후 이전 Compose 프로젝트는 다음 배포까지 실행 상태로 유지됩니다. 배포할 구성 요소와 이전 SHA를 입력해 해당 운영 이미지를 다시 배포할 수 있으며, 공유 DB의 현재 스키마와 호환되어야 합니다. 이전 컨테이너 및 이미지와 DB 덤프의 보존 공간은 운영자가 관리합니다.
