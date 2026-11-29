# hanbis

점심으로 한식 뷔페를 즐겨 찾는 직장인을 위한 급식 정보 제공 서비스이자 커뮤니티입니다.

## 이름의 유래

**한식 뷔페 → 한뷔 → 한뷔 + s → hanbis**

## 만들고자 하는 서비스

- 한식 뷔페의 식단과 이용 정보를 확인합니다.
- 오늘의 점심 메뉴와 방문 경험을 공유합니다.
- 한식 뷔페를 애용하는 직장인들이 정보를 나누고 소통합니다.

## MVP

등록된 한뷔의 최신 게시물 이미지를 매일 한국 시간 10시에 수집하고 PaddleOCR로 원문을 읽습니다. 홈에는 **식단 날짜가 오늘인 식단**만 표시하고, 한뷔를 누르면 날짜별 원본 이미지와 식단 텍스트를 볼 수 있습니다. 오늘 날짜로 확인된 식단이 없으면 미등록으로 표시합니다. 식단 날짜는 내용의 날짜 → 소스 게시일 → 수집일 순서로 결정합니다.

인증·관리자 화면·쓰기 API는 없습니다. 운영자는 DB와 CLI로 대상을 관리합니다. 수집 이전 게시물 일괄 조회, 메뉴 분류·교정, 게시물 편집 버전 보관, 커뮤니티는 구현 범위에 포함하지 않습니다.

| 위치 | 역할 |
| --- | --- |
| `apps/web` | Next.js App Router, React 19, Astryx 기본 테마 |
| `apps/api` | Nest 모노리스, Prisma/PostgreSQL, 크론, Playwright/igflare 수집, OCR 처리 |
| `apps/ocr-worker` | Python 3.11, FastAPI, PaddleOCR 한국어 CPU 모델, uv |
| `packages/contracts` | 프론트·백엔드 공유 조회 응답 타입 |

## Docker Compose로 실행

Docker Compose v2 또는 Podman Compose를 사용합니다. OCR은 호스트에 맞는 ARM64·AMD64 CPU 컨테이너로 실행하며 ARM Mac에서도 에뮬레이션 없이 동작합니다. 최초 실행 시 한국어 모델을 다운로드합니다.

```sh
cp .env.example .env
# .env에 스크랩용 Instagram 계정·비밀번호를 설정
docker compose up --build -d
# 별도 터미널에서 서비스별 로그를 확인합니다.
docker compose logs -f api
docker compose logs -f ocr-worker
```

- 웹: http://localhost:3000
- 읽기 API: http://localhost:4000/api/hanbis
- 상태: http://localhost:4000/health
- PostgreSQL: `127.0.0.1:5432` (`.env`의 `POSTGRES_PORT`로 변경 가능)

API가 시작할 때 마이그레이션과 멱등 시드를 실행합니다. PostgreSQL, 이미지, Instagram 세션, OCR 모델을 각각 named volume에 보관하며 컨테이너를 재생성해도 유지합니다. `docker compose down -v`는 이 데이터를 삭제합니다. OCR 워커 포트는 외부에 공개하지 않습니다.

`docker`가 Podman 별칭인 환경에서는 `podman compose up --build -d`를 사용해도 됩니다. [Podman Compose 1.0.6](https://github.com/containers/podman-compose/blob/v1.0.6/podman_compose.py)은 서비스의 `platform`을 빌드에 전달하지 않아 빌드·실행 아키텍처가 달라질 수 있으므로 플랫폼을 강제하지 않고 호스트의 네이티브 아키텍처를 사용합니다. 이 버전의 원격 로그 조회는 여러 컨테이너를 한 번에 지정할 수 없으므로 위와 같이 서비스별로 실행합니다.

각 영속 볼륨은 전용 서비스만 사용하므로 `:Z`로 마운트합니다. SELinux가 활성화된 Podman VM에서 컨테이너를 재생성할 때 캐시·데이터의 보안 레이블을 새 컨테이너에 맞춰 갱신하며, 모델 캐시의 이전 레이블로 인한 `Permission denied`를 방지합니다.

카카오 수집은 Chromium headless shell을 `headless: true`와 `--js-flags=--jitless`로 실행합니다. SELinux Enforcing 환경에서 V8의 실행 가능 메모리 할당이 `execheap`으로 차단되어 `browser.newPage: Target crashed`가 발생하는 문제를 방지합니다. SELinux 정책은 유지하며, JIT 비활성화로 JavaScript 실행 성능이 낮아질 수 있습니다. 수집 실패 시 자동 재시도는 하지 않습니다.

Instagram 최초 로그인은 대화형 CLI로 진행합니다. 2FA 코드를 입력하거나 `.env`의 `INSTAGRAM_TOTP_SECRET`을 사용할 수 있습니다. 일반 이메일 인증 챌린지도 지원합니다. 앱에서 직접 확인해야 하는 챌린지는 Instagram에서 처리한 뒤 로그인 명령을 다시 실행하세요.

```sh
docker compose exec api pnpm cli instagram:login
docker compose exec api pnpm cli scrape --all
```

매 수집마다 로그인하지 않고 저장된 장치·세션을 재사용합니다. 만료·차단·추가 인증 요구는 실패 이력에 남기며, 운영자가 위 명령으로 세션을 갱신합니다. 로그인 명령의 새 세션은 다음 수집부터 적용됩니다.

## 로컬 개발

Node **22.23.5**, pnpm **10.34.9**, Python **3.11**, uv가 필요합니다. `.nvmrc`와 `packageManager`를 기준으로 도구 버전을 맞춥니다.

```sh
cp .env.example .env
nvm install
nvm use
corepack enable
pnpm install
pnpm --filter @hanbis/api exec playwright install chromium
docker compose up -d postgres
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

별도 터미널에서 실행합니다.

```sh
# Python 의존성과 모델은 첫 실행 시 설치·다운로드됩니다.
pnpm --filter @hanbis/ocr-worker dev
```

```sh
pnpm dev
```

API·시드·마이그레이션·CLI는 루트 `.env`를 읽습니다. Next는 기본적으로 `127.0.0.1:4000`의 API에 연결하며 다른 주소를 쓰려면 실행 환경에 `API_INTERNAL_URL`을 설정합니다. 브라우저의 API·이미지 요청은 Next가 Nest로 프록시합니다.

## 대상 추가와 스케줄 변경

시드:

| 한뷔 | 소스 ID | 타입 | 대상 |
| --- | --- | --- | --- |
| 밥플러스 서울숲점 | `10000000-0000-4000-8000-000000000001` | `kakao_channel` | https://pf.kakao.com/_jxjLzn/posts |
| 그린한식뷔페 | `10000000-0000-4000-8000-000000000002` | `instagram` | https://www.instagram.com/green_food_buffet/ |

시드는 고정 ID를 사용하며 재실행해도 기존 이름·URL·설정·크론·활성 여부를 덮어쓰지 않습니다.

```sh
docker compose exec postgres psql -U hanbis -d hanbis
```

```sql
-- 한뷔와 소스를 한 번에 추가합니다. 같은 한뷔에 소스를 더 연결할 수도 있습니다.
WITH new_hanbi AS (
  INSERT INTO "Hanbi" (id, name) VALUES (gen_random_uuid(), '새 한뷔') RETURNING id
)
INSERT INTO "ScrapeSource" (id, "hanbiId", type, url, config, cron)
SELECT gen_random_uuid(), id, 'instagram', 'https://www.instagram.com/example_buffet/',
       '{"username":"example_buffet"}'::jsonb, '0 10 * * *'
FROM new_hanbi;

-- Kakao는 type='kakao_channel', URL='https://pf.kakao.com/_채널ID/posts', config='{}'를 사용합니다.
UPDATE "ScrapeSource" SET cron = '0 11 * * *' WHERE id = '대상 소스 UUID';
UPDATE "ScrapeSource" SET active = false WHERE id = '대상 소스 UUID';
```

크론은 **5개 필드·분 단위·Asia/Seoul 고정**입니다. 매분 DB 설정을 다시 읽으므로 재시작할 필요가 없습니다. 같은 소스의 동시 실행은 PG advisory lock으로 막고 예약 시각별 고유 키로 중복 실행을 방지합니다. 서버가 중단된 동안 놓친 예약을 소급 실행하지 않습니다. API는 상시 실행하는 단일 인스턴스 구성이 기본입니다.

기존 타입은 DB에 대상만 추가합니다. 새로운 플랫폼은 `ScraperAdapter` 구현을 추가하고 `ScraperRegistry`에 등록합니다. 게시 시각·원문 URL·이미지 목록을 반환하면 공통 저장/OCR 파이프라인이 처리합니다.

카카오는 화면 최상단 글(고정 글 포함), Instagram은 사용자 피드 첫 페이지에서 게시 시각이 가장 최근인 글을 선택합니다. Instagram 피드에서 시각을 확인할 수 없으면 첫 비고정 게시물의 상세 정보를 조회합니다. 최신 글에 이미지가 없으면 이전 글로 대체하지 않습니다. 캐러셀의 사진만 순서대로 수집하며 동영상·릴스 표지는 제외합니다. 게시 시각이 없어도 수집을 진행합니다.

### 식단 날짜 정책

본문과 이미지 OCR의 `2026-11-23`, `2026.11.23`, `2026/11/23`, `2026년 11월 23일`, `11월 23일`, `11/23`, `11.23` 형식을 읽습니다. 연도가 없을 때만 소스 게시일(없으면 수집일)과 가장 가까운 연도를 보충하며 연말·연초를 처리합니다.

이미지 다운로드·OCR 처리가 끝나면 다음 우선순위로 한국 날짜를 결정합니다.

1. **내용**: 이미지 또는 게시글 본문에서 확인한 날짜 (`CONTENT`).
2. **소스 메타데이터**: 내용에 날짜가 없으면 카카오의 게시/생성 시각, Instagram의 게시 시각 (`SOURCE_METADATA`).
3. **수집 시점**: 소스 시각도 없으면 해당 게시물을 최초 수집한 시각 (`SCRAPED_AT`). 같은 게시물을 다시 수집해도 이 날짜를 이동시키지 않습니다.

“오늘/내일”만 적힌 글은 내용에서 명시적 날짜를 찾지 못한 것으로 처리합니다. 여러 명시적 날짜가 충돌하는 주간 식단 등은 임의로 하나를 고르지 않고 `CONFLICT`로 남깁니다. 날짜를 결정한 단계는 `MenuPost.mealDateBasis`, 구체적인 추출 근거는 `mealDateEvidence`에 보관합니다. 상세 화면은 게시일·수집일 기준 여부를 표시합니다.

`mealDateStatus`: `PENDING`(이미지 처리 대기), `CONFIRMED`(날짜 결정), `CONFLICT`(내용 날짜 충돌), `UNRESOLVED`(이전 정책 호환 상태). 홈에는 `CONFIRMED`만 포함합니다. 미확정 이력도 상세 화면에서 확인할 수 있습니다. 날짜 내림차순, 같은 날짜는 최초 수집 시각 내림차순이며 미확정은 마지막에 표시합니다. 정책 마이그레이션 후 API가 기존 OCR로 날짜를 다시 계산하므로 재다운로드·재추론은 필요하지 않습니다.

프론트의 자동 인식 안내는 페이지당 최대 한 번만 표시합니다. 이미지별로 같은 주의 문구를 반복하지 않습니다.

## 수집·OCR 운영

```sh
pnpm scrape --source 10000000-0000-4000-8000-000000000001
pnpm scrape --all
pnpm ocr:retry --image <이미지-UUID>
pnpm ocr:retry --failed

# Compose에서는 각 명령을 다음처럼 실행합니다.
docker compose exec api pnpm cli scrape --source 10000000-0000-4000-8000-000000000001
docker compose exec api pnpm cli ocr:retry --failed
```

수집 CLI는 다운로드 후 종료하고, 실행 중인 API가 5초 주기로 대기 이미지를 OCR 워커에 전달합니다. 원본을 먼저 저장하므로 OCR 실패 중에도 이미지를 볼 수 있습니다. OCR은 이미지별로 성공·실패를 기록하며 `ocr:retry`는 실패 이미지만 대기로 돌립니다. 중단된 `PROCESSING` 이미지는 다음 소비자가 자동 재개합니다. 네트워크·모델 오류로 실패한 작업은 자동 반복하지 않습니다.

동일 게시물 ID는 하나의 식단으로 유지하고 이미지 해시가 같으면 파일·OCR을 중복 생성하지 않습니다. 수정된 이미지의 결과는 재인식하며, 게시물 편집 버전은 별도로 보관하지 않습니다. 파일은 내용 해시로 저장하며 자동 삭제하지 않습니다.

```sql
SELECT id, "sourceId", trigger, status, "startedAt", "finishedAt", error
FROM "ScrapeRun" ORDER BY "startedAt" DESC LIMIT 30;

SELECT id, "postId", position, "ocrStatus", "ocrText", "ocrError"
FROM "MenuImage" ORDER BY "createdAt" DESC LIMIT 30;
```

`ScrapeRun.status`: `RUNNING / SUCCEEDED / UNCHANGED / FAILED`.
`MenuImage.ocrStatus`: `PENDING / PROCESSING / SUCCEEDED / FAILED`.
줄별 텍스트·신뢰도·좌표·모델 정보는 `MenuImage.ocrResult`에 저장합니다.

`.env`, `data/`, 세션 파일은 Git에 포함하지 않습니다. DB·볼륨을 함께 백업해야 원본과 이력을 복원할 수 있습니다.

## 조회 API

| 요청 | 응답 |
| --- | --- |
| `GET /api/hanbis?date=YYYY-MM-DD` | `{ date, hanbis: [{ id, name, menus }] }`, 기본 날짜는 한국의 오늘 |
| `GET /api/hanbis/:id` | `{ id, name }` |
| `GET /api/hanbis/:id/menus?cursor=...&limit=20` | `{ items, nextCursor }`, 최대 50개, 식단 날짜·최초 수집 시각 내림차순 |
| `GET /media/:imageId` | 저장된 원본 이미지 |
| `GET /health` | DB·워커 정상이면 200, 장애 시 503 |

활성 한뷔만 조회할 수 있습니다. 식단 없는 한뷔도 홈 응답에 포함합니다. 이미지를 하나도 다운로드하지 못한 게시물은 조회에서 제외합니다. 오류 상세와 세션 정보는 공개 응답에 포함하지 않습니다.

내부 워커는 `GET /health`, `POST /ocr`를 제공합니다. OCR 입력은 multipart의 `image`(최대 20 MiB), 응답은 `{ text, lines: [{ text, confidence, polygon }], model }`입니다.

## 검증

```sh
pnpm db:generate
pnpm typecheck
pnpm lint
pnpm test
pnpm test:worker
pnpm build
pnpm --filter @hanbis/web exec astryx doctor --built src
```

통합 테스트는 데이터를 초기화하므로 **이름이 `_test`로 끝나는 전용 DB**만 허용합니다. 먼저 해당 DB에 마이그레이션을 적용합니다. 테스트는 로컬 포트 `18080`에서 이미지·OCR 응답 fixture를 제공합니다.

```sh
docker compose exec postgres createdb -U hanbis hanbis_test
DATABASE_URL=postgresql://hanbis:hanbis-local@127.0.0.1:5432/hanbis_test pnpm db:migrate
HANBIS_TEST_DATABASE_URL=postgresql://hanbis:hanbis-local@127.0.0.1:5432/hanbis_test pnpm test:integration
```

`pnpm test`는 외부 서비스에 접속하지 않으며 Playwright Chromium이 필요합니다. `test:worker`는 가짜 추론 엔진으로 HTTP 입력·출력·실패를 검증합니다. 실제 카카오 수집과 PaddleOCR 추론은 실행 환경에서 별도로 확인하고, Instagram 실수집에는 유효한 계정과 세션이 필요합니다.

### 2026-11-22 검증 결과

- 단위/fixture 24개, PostgreSQL 통합 10개, Python 워커 4개 통과. 린트·타입 검사·프로덕션 빌드 통과.
- 실제 카카오 이미지 다운로드 → PaddleOCR 한국어 추론 → PostgreSQL 저장 → API 반환 확인. 11월 20일 게시 이미지의 **11월 23일 식단 날짜**를 내용에서 추출했으며, 재수집 시 게시물 1개·이미지 1개를 유지하고 실행 이력만 추가됨.
- 별도로 생성한 한국어 이미지의 “오늘의 식단 / 제육볶음 / 김치찌개”를 실제 CPU 모델로 확인.
- 375px 모바일·1280px 데스크톱 화면 확인. 가로 넘침 없음, 20개에서 21개로 더 보기 정상, 자동 인식 안내는 페이지당 한 번.
- 계정 설정 후 `igflare` 실제 로그인 → 그린한식뷔페 최신 게시글 이미지 9장 다운로드 → PaddleOCR 9장 처리 → DB 저장·조회 API 반환 확인. 원본 이미지 API 9건의 SHA-256 일치 확인. 저장된 세션을 재사용한 두 번째 수집은 `UNCHANGED`이며 게시물 1개·이미지 9개를 유지함. 식단 날짜는 게시글 메타데이터 기준 11월 20일로 결정됨.
- 실제 DB와 Prisma 스키마 차이 없음. 컨테이너 실행 검증은 아래 2026-11-23 Podman 결과를 참고합니다.

### 2026-11-23 Podman 호환성 검증

- Mac ARM64, Podman 4.9.2 클라이언트·4.9.3 서버, Podman Compose 1.0.6에서 이미지 빌드와 서비스 기동 확인.
- 네이티브 ARM64 Paddle CPU 사용, 헬스체크 `CMD-SHELL` 전환, 모델 검사 환경변수 수정 및 전용 볼륨 `:Z` 레이블 적용.
- 웹 HTTP 200, PostgreSQL·OCR·API 정상 헬스체크 확인. 컨테이너 안에서 카카오·Instagram 실제 수집과 이미지 10장 OCR 완료.
- 전체 컨테이너 재생성 후 게시물 2개·이미지 10개·OCR 결과·Instagram 세션·모델 캐시 보존 확인. 캐시 재다운로드 없이 재기동.
- Docker Desktop과 Linux AMD64에서의 직접 실행은 별도 미검증.

## 브랜치

- `main`: 배포 기준 브랜치
- `dev`: 개발 통합 브랜치이자 일반 PR의 기본 대상
- `prefix/eng-task-summary`: 작업 브랜치
