# hanbis

직장인을 위한 한식 뷔페 식단·이용 정보 서비스입니다. 운영자가 PC에서 식단표를 읽고 정제한 메뉴를 관리자 API로 등록합니다. 서버는 스크래핑이나 OCR을 실행하지 않으며 식단표 원본 이미지를 보관하지 않습니다. 매장이 게시한 음식 실물 사진은 선택적으로 등록할 수 있습니다.

## 구성

| 위치 | 역할 |
| --- | --- |
| `apps/api` | NestJS, Zod DTO, Drizzle/PostgreSQL, 관리자 API, R2, 식단 OG 생성 |
| `apps/web` | Next.js App Router, React, Astryx, 서버 메타데이터 |
| `packages/contracts` | 도메인별 공유 인터페이스. `@hanbis/contracts/hanbi`, `/menu`, `/upload`, `/auth`, `/user`로 직접 import |
| `ops` | 운영자 PC용 메뉴 후보 추출 도구·의존성·테스트 |
| `scripts` | 구조 검사와 린트 규칙 |

API는 컨트롤러 → 서비스 → 레포지토리 구조입니다. 일반 레포지토리는 테이블 하나를 담당하고 조인은 전용 레포지토리로 분리합니다. 서비스가 업무 규칙과 ALS 트랜잭션을 담당합니다. 중첩 트랜잭션은 기존 트랜잭션에 합류하며 내부 실패를 catch해도 전체 커밋을 거부합니다. 상세 규칙은 [API 개발 규칙](apps/api/AGENTS.md)에 있습니다.

모든 PK·관계 ID는 DB에서 bigint, API에서는 10진수 문자열입니다. **DB 외래 키 제약은 없으며 참조 정합성은 서비스에서 관리합니다.** 식단은 매장·날짜당 한 건이며 재등록하면 ID를 유지하면서 메뉴와 음식 사진 전체를 교체합니다. 날짜는 한국 날짜 `YYYY-MM-DD`이고 운영자가 확정합니다.

## 첫 실행

Node 22.23.5 이상 23 미만, pnpm 10.34.9, PostgreSQL 17을 사용합니다.

```sh
cp .env.example .env
# .env의 관리자 키와 R2 설정을 채웁니다.
corepack enable
pnpm install --frozen-lockfile
```

`ADMIN_API_KEY`는 32자 이상이며 운영 환경마다 무작위로 생성합니다. `openssl rand -hex 32`로 만들 수 있습니다. 키와 R2 인증정보는 API에만 전달하고 web·클라이언트 코드에 넣지 않습니다.

### 새 DB 정책

이 릴리즈는 기존 Prisma DB와 호환되지 않습니다. 데이터·UUID·기존 응답 형식의 이전은 지원하지 않습니다. **새 빈 DB를 준비해서 마이그레이션합니다.** 기존 DB나 볼륨을 자동 삭제하지 않습니다. Compose도 기존 `pg_data`와 다른 `pg_data_release` 볼륨을 사용하므로 이전 데이터는 남아 있습니다. 같은 PostgreSQL 포트를 사용하는 기존 스택은 먼저 정지하거나 `POSTGRES_PORT`를 변경하세요.

로컬 DB 기동과 마이그레이션·시드·서버 실행은 아래 개발 절차를 따릅니다.

시드는 ID `1` 밥플러스 서울숲점, ID `2` 그린한식뷔페를 추가하며 기존 ID의 매장 정보는 덮어쓰지 않습니다. 새 매장은 관리자 API로 등록합니다. 마이그레이션 생성은 개발 시 `pnpm db:generate`, 적용은 `pnpm db:migrate`입니다.

### 개발 DB와 서버 실행

```sh
docker compose -f compose.dev.yaml up -d --wait
pnpm db:migrate
pnpm db:seed
API_INTERNAL_URL=http://127.0.0.1:4000 NEXT_PUBLIC_API_URL=http://127.0.0.1:4000 SITE_URL=http://localhost:3000 pnpm dev
```

개발 Compose에는 PostgreSQL 17만 있으며 `127.0.0.1:${POSTGRES_PORT:-5432}`에 바인딩합니다. API·웹은 CLI로 각각 한 개씩 실행하고 소스 변경을 반영합니다. DB 비밀번호·포트를 바꾸면 `.env`의 `DATABASE_URL`도 맞추세요.

운영은 별도 `compose.prod.yaml`을 사용합니다. VM 한 대에 Nginx 1개·API 2개·웹 2개·PostgreSQL 1개를 실행합니다. 마이그레이션·시드는 초기화 서비스에서 한 번 실행합니다. GHCR 이미지 게시, Origin 인증서, DB의 VCN 접근 제한과 Bastion 연결은 [운영 배포 절차](ops/deploy.md)를 따르세요.

개발·운영의 프로젝트명과 DB 볼륨은 분리됩니다. 이전 Compose의 `hanbis_pg_data_release`·`hanbis_pg_data`는 자동 삭제하거나 이관하지 않습니다. API 이미지에는 한국어 PNG 렌더링용 Pretendard Regular/Bold가 포함됩니다.

- [웹 화면](http://localhost:3000)
- [API 서버](http://localhost:4000/api/v1/hanbis)
- [상태 점검](http://localhost:4000/health)

`SITE_URL`은 외부에 공개할 웹 주소으로 설정합니다. 로컬 개발 시 웹 환경에 서버 렌더링용 `API_INTERNAL_URL`, 브라우저용 `NEXT_PUBLIC_API_URL`, `SITE_URL`을 전달합니다. Next는 루트 `.env`를 자동으로 읽지 않으므로 환경 변수를 셸에 내보내거나 `apps/web/.env.local`에 설정하세요. 운영 빌드에서는 `NEXT_PUBLIC_API_URL`을 설정하지 않으며 브라우저 요청은 동일 origin의 Nginx를 통해 API에 도달합니다. `NEXT_PUBLIC_*` 관리자 키는 만들지 않습니다.

## 계정과 인증

계정 API는 이메일 인증 가입, 로그인, 토큰 갱신·로그아웃, 내 프로필, 비밀번호 재설정과 탈퇴 계정 복구를 제공합니다. 이메일 인증 코드와 일회용 검증 토큰은 각각 10분, 5분 유효합니다. 인증 요청은 계정 유무를 드러내지 않는 같은 응답 메시지를 반환합니다. 세부 경로와 예제는 [API 인증 안내](apps/api/README.md#계정-인증-및-사용자-api)를 참고하세요. 이메일 소유권 확인 시각이 없는 계정은 모든 환경에서 인증할 수 없으며, 개발 DB에서 기존 계정을 수동 확인하는 절차는 API 안내에 있습니다.

가입과 비밀번호 재설정에는 15~128자의 NFC 정규화 비밀번호가 필요하고, 닉네임은 공백을 정리한 NFC 1~30자입니다. API가 발급하는 access token은 5분, refresh token은 최대 7일 유효합니다. 로그인·가입 응답은 `{ user, tokens: { accessToken, refreshToken, accessTokenExpiresAt, refreshTokenExpiresAt } }` JSON입니다. API는 인증 쿠키를 설정하지 않으며 웹 클라이언트는 두 토큰을 `localStorage`에 보관하고 access token은 `Authorization: Bearer`로, refresh token은 `/api/v1/auth/refresh` JSON 본문으로 보냅니다.

사용자 변경 요청에는 API 환경의 `SITE_URL`과 정확히 같은 웹 `Origin`이 필요하고, 본문이 있는 요청은 JSON을 사용합니다. 운영 배포 설정에서는 `SITE_URL`을 `https://SITE_HOST`로 맞춥니다. `securityStamp`는 기존 인증을 무효화하기 위한 사용자별 정수 버전 카운터이며 0에서 시작합니다. 비밀번호 변경·재설정, 탈퇴, 복구 시 1 증가하여 DB 값과 일치하지 않는 토큰·Redis 세션·검증 상태의 사용을 거부합니다. Redis 상태는 각 TTL에 따라 만료됩니다. 닉네임 수정과 해시 재계산은 값을 올리지 않습니다. PostgreSQL이 정상이어도 Redis 장애가 있으면 인증 작업은 503을 반환할 수 있습니다.

### 계정 관리

다음 예제에서 `API_URL`은 API origin, `ACCESS_TOKEN`은 로그인 응답의 access token, `USER_ID`는 같은 응답의 `user.id`입니다. 토큰 사용자의 ID와 다른 사용자 ID를 요청하면 403을 반환합니다.

```sh
curl --fail-with-body "$API_URL/api/v1/users/$USER_ID" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

curl --fail-with-body -X PATCH "$API_URL/api/v1/users/$USER_ID" \
  -H "Origin: $SITE_URL" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"nickname":"새 닉네임"}'

curl --fail-with-body -X POST "$API_URL/api/v1/users/$USER_ID/password" \
  -H "Origin: $SITE_URL" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"currentPassword":"현재 비밀번호","newPassword":"새로운 15자 이상 비밀번호"}'
```

프로필 응답에는 10진수 문자열 `id`, 이메일, 닉네임, 이메일 소유권 확인 시각과 계정 생성 시각만 포함합니다. 탈퇴는 `DELETE /api/v1/users/:id`에 `{"currentPassword":"..."}`를 보내며, 성공하면 204입니다. 관리자 계정 정리는 `POST /api/v1/admin/users/purge`의 `x-admin-api-key`로만 실행합니다. 운영자는 `withdrawnBefore` 기준 시각과 선택적인 `limit`(기본 100, 최대 500)·10진수 `cursor`를 직접 정합니다. 자동 예약이나 14일 보존 규칙은 없으며, 기준 시각보다 먼저 탈퇴한 계정만 정리합니다.

OG 이미지는 저장소의 `apps/api/assets/fonts`에 포함된 Pretendard v1.3.9 Regular/Bold를 사용합니다. 별도 시스템 폰트 설치 없이 macOS와 Linux에서 같은 폰트로 렌더링하며, PNG는 메모리에서만 생성합니다. 폰트 라이선스는 같은 디렉터리에 포함됩니다.

## Cloudflare R2 설정

1. 버킷을 만들고 해당 버킷의 객체 읽기·쓰기 권한을 가진 API 자격증명을 준비합니다.
2. `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`을 API 환경에 설정합니다.
3. 버킷에 공개 도메인을 연결하고 `CDN_BASE_URL=https://cdn.your-domain.example`로 설정합니다. 운영에서는 `r2.dev` 대신 공개 도메인을 사용합니다.
4. 필요하면 CDN 캐시 규칙을 적용합니다. OG는 입력 해시별 경로와 immutable 캐시 헤더를 사용합니다.

사전 서명된 PUT 요청은 R2 S3 API 도메인, 공개 이미지는 CDN 도메인을 사용합니다. 브라우저로 직접 업로드한다면 R2 CORS에 실제 도구의 출처 주소, `PUT`, `Content-Type`을 허용하세요. curl 업로드에는 CORS 설정이 필요하지 않습니다. 참고: [R2 사전 서명 URL](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [공개 버킷과 도메인](https://developers.cloudflare.com/r2/buckets/public-buckets/).

## 운영자 등록

애플리케이션 API 경로는 `/api/v1/...`로 시작하며, 상태 점검 경로 `/health`는 운영 경로로 유지합니다.

예제의 `API_URL`, `ADMIN_API_KEY`는 셸 환경변수로 설정합니다. 관리자 API는 모두 `x-admin-api-key`를 요구합니다. 관리자 화면이나 Instagram 로그인·수집·OCR 재시도 API는 제공하지 않습니다.

### 매장

```sh
curl --fail-with-body "$API_URL/api/v1/admin/hanbis" \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"name":"새 매장","address":"서울시 예시 주소","latitude":37.54,"longitude":127.04,"businessDays":[1,2,3,4,5],"businessHours":"평일 11:00~14:00","isClosed":false}'
```

`businessDays`는 일요일 `0`부터 토요일 `6`까지입니다. `null`은 미확인, 빈 배열은 정기 영업일 없음입니다. 좌표는 두 값을 함께 입력하거나 함께 `null`로 지웁니다. 주소·좌표·영업 정보는 미입력 시 `null`, 폐업 여부는 기본 `false`입니다. 수정은 `PATCH /api/v1/admin/hanbis/:id`, 관리자 목록은 `GET /api/v1/admin/hanbis`입니다.

폐업 매장은 홈에서 제외하고 기존 매장 상세·일자별 식단은 폐업 표시와 함께 유지합니다. 공개 매장 삭제 API는 제공하지 않습니다.

### 음식 사진 등록

식단표가 아닌 **음식 실물 사진**에만 사용합니다. 지원 형식은 JPEG·PNG·WebP, 최대 크기는 20 MiB입니다.

```sh
curl --fail-with-body "$API_URL/api/v1/admin/uploads/presign" \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"contentType":"image/jpeg","size":123456}' > /tmp/upload.json
```

`size`는 실제 파일 바이트 수입니다. 응답은 `{ uploadUrl, cdnUrl, headers, expiresAt }`이며 서명은 10분간 유효합니다. 다음 예제는 JSON 조회에 jq를 사용합니다.

```sh
curl --fail-with-body -X PUT "$(jq -r .uploadUrl /tmp/upload.json)" \
  -H 'Content-Type: image/jpeg' \
  --upload-file /path/to/food.jpg
jq -r .cdnUrl /tmp/upload.json
```

발급 시 지정한 MIME·크기와 실제 업로드가 일치해야 합니다. `Content-Length`는 curl 또는 브라우저가 실제 파일에서 설정합니다. 업로드 성공 후 CDN URL을 아래 식단의 `photoUrls`에 넣습니다. **별도 complete 호출은 없습니다.** 서버는 운영자의 업로드 성공 여부를 신뢰하고 등록 시 R2 존재 확인을 하지 않습니다. 설정된 CDN의 `food-photos/` 경로 URL만 허용합니다.

### 식단

로컬 후보 추출과 설치 방법은 [운영 도구 안내](ops/README.md)를 참고하세요. 운영자가 최종 메뉴 이름과 식단 날짜를 확정합니다.

```sh
curl --fail-with-body -X PUT "$API_URL/api/v1/admin/hanbis/1/menus?date=2026-11-29" \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"items":["제육볶음","김치찌개","공기밥"],"sourceUrl":"https://example.com/posts/menu","publishedAt":null,"photoUrls":[]}'
```

API 입력에서 메뉴 이름은 순서 있는 문자열 배열, 사진도 순서 있는 CDN URL 배열입니다. DB에서는 메뉴 항목·사진·영업일·OG 캐시를 별도 테이블로 정규화하며, 서비스 트랜잭션에서 변경·삭제의 정합성을 보장합니다. 사진이 없어도 등록할 수 있습니다. `publishedAt`과 `photoUrls`는 생략하면 각각 `null`, `[]`입니다. 같은 날짜 재요청은 기존 식단을 교체합니다. 삭제는 `DELETE /api/v1/admin/hanbis/:id/menus?date=:date`이며 파일은 자동 삭제하지 않습니다.

## 조회·공유 API

| 요청 | 응답 |
| --- | --- |
| `GET /api/v1/hanbis?date=YYYY-MM-DD` | `{ date, hanbis: [{ ...hanbi, menu }] }`, 기본 날짜는 한국의 오늘, 식단이 없으면 `menu: null` |
| `GET /api/v1/hanbis/:id` | 매장 위치·영업 정보·폐업 여부 |
| `GET /api/v1/hanbis/:id/menus?cursor=...&limit=20` | `{ items, nextCursor }`, 날짜 내림차순, 최대 50개 |
| `GET /api/v1/hanbis/:id/menus?date=:date` | 해당 날짜 식단과 음식 사진 CDN URL |
| `GET /api/v1/hanbis/:id/menus/og?date=:date` | `{ imageUrl, width, height }`, OG 최초 생성 및 재사용 |
| `GET /health` | DB 연결 정상이면 200, 장애 시 503 |

매장 이력 페이지는 `/hanbis/:id`, 일자별 공유 페이지는 `/hanbis/:id/menus/:date`입니다. 일자별 페이지 최초 조회 때 서버에서 매장명·날짜·메뉴 이름으로 1200×630 PNG를 생성해 R2에 올립니다. 식단 등록 직후 `ogImageUrl`은 `null`이고 생성 이후 CDN URL을 제공합니다. 홈·매장 이력은 기본 OG를 사용합니다. `menu_og_images.content_hash`는 매장명·날짜·메뉴·템플릿 버전의 SHA-256으로, 같은 콘텐츠의 생성 중복을 줄이고 변경 시 캐시를 무효화하며 생성 중 수정된 식단에 이전 이미지를 게시하지 않도록 사용합니다.

OG는 음식 사진을 합성하지 않습니다. 긴 메뉴 목록은 요약하며 전체 식단은 본문에 표시합니다. 입력과 템플릿 버전의 해시를 경로로 사용하므로 수정 후에는 새 URL이 생성됩니다. 생성 중 수정된 이전 결과는 현재 식단에 연결하지 않습니다. R2·렌더링 장애 시 기본 OG를 제공하고 다음 요청에서 다시 시도합니다. 이전 OG와 연결 해제된 음식 사진의 자동 정리는 이번 릴리즈에 포함하지 않습니다.

## 프레임워크 기본 구성

API는 Nest CLI 12.0.15의 기본 ESM·Vitest·Oxlint 템플릿으로 생성했습니다. 생성된 TypeScript·Nest CLI 설정을 유지하고, `ConfigService`, Drizzle, Zod, R2, PNG 렌더링 의존성을 pnpm으로 추가했습니다. Oxlint의 기본 타입 검사에 메서드 간 빈 줄·기본 JS 중괄호 스타일(여는 중괄호는 같은 줄) 검사를 추가했습니다. `pnpm --filter @hanbis/api start:dev`와 `pnpm --filter @hanbis/api build`는 Nest CLI를 직접 사용합니다.

웹은 create-next-app 16.4.6의 App Router·TypeScript·ESLint 템플릿에서 시작해 Astryx 화면을 이관했습니다. 생성된 Cache Components·Partial Prefetching 설정을 유지하며, 요청별 식단 데이터는 `connection()` 이후 조회합니다. 단위 테스트는 소스 옆, PostgreSQL HTTP e2e는 `apps/api/test`에 있습니다. 백업 앱은 로컬의 `apps/api-backup`, `apps/web-backup`에 보존하며 워크스페이스·Git·Docker 대상에서 제외합니다.

## 검증

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:python
pnpm build
pnpm test:web
pnpm --filter @hanbis/web exec astryx doctor --built src
```

Nest CLI 기본 Vitest로 서비스 스펙을 실행하고, HTTP e2e 테스트는 Testcontainers가 생성한 PostgreSQL 17 전용 컨테이너에서 Drizzle 마이그레이션을 적용합니다. Docker 호환 엔진이 실행 중이어야 하며 외부 DB URL은 사용하지 않습니다. 테스트 종료 시 컨테이너를 제거합니다. Podman에서는 필요에 따라 `DOCKER_HOST`를 해당 소켓으로 지정하고 `TESTCONTAINERS_RYUK_DISABLED=true`를 설정하세요.

```sh
pnpm test:integration
```

일반 테스트는 외부 서비스에 접속하지 않습니다. `pnpm test:web`은 빌드 후 실행하며 로컬 API 대역와 Playwright Chromium으로 모바일·데스크톱, 더 보기, 최초 HTML의 OG를 검증합니다. Chromium이 없으면 `pnpm exec playwright install chromium`으로 설치합니다. PostgreSQL 통합 테스트는 실제 트랜잭션·관리자 HTTP API·참조 검증·페이지네이션·OG 변경 경쟁을 확인하며 R2 저장만 가짜 어댑터로 대체합니다. 실제 R2에는 설정 후 음식 사진 사전 서명 PUT과 일자별 페이지의 PNG CDN 조회를 별도로 확인하세요.

## 브랜치와 릴리즈

- `main`: 배포 기준
- `dev`: 개발 통합, 일반 PR 기본 대상
- `prefix/eng-task-summary`: 작업 브랜치

작업 단위별 한국어 커밋과 `Co-authored-by: Codex <noreply@openai.com>`을 사용합니다. PR 제목은 `prefix(scope): 한국어 요약`, 본문은 한국어로 작성하고 마지막에 `🤖 이 PR은 Codex가 작성했습니다`를 붙입니다.
