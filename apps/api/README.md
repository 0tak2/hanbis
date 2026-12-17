# 식단 API

Nest 기반의 매장·식단 조회 및 관리자 등록 서버입니다. PostgreSQL에 정규화한 데이터를 저장하고 Cloudflare R2에 음식 사진과 OG 이미지를 보관합니다.

## 실행

명령은 저장소 루트에서 실행합니다. 환경 변수는 [루트 안내](../../README.md)의 첫 실행 절차와 `.env.example`을 참고하세요.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm --filter @hanbis/api start:dev
```

기본 포트는 `4000`입니다. 실행 환경의 변수가 `.env` 값보다 우선하고, 환경 파일은 저장소 루트 `.env`, 현재 작업 디렉터리 `.env` 순으로 읽습니다. Zod 검증에 필요한 값이 없거나 형식이 맞지 않으면 서버 시작이 실패합니다.

```sh
pnpm --filter @hanbis/api build
pnpm --filter @hanbis/api start:prod
```

## 디렉터리

| 경로 | 역할 |
| --- | --- |
| `src/auth` | 사용자 이메일 인증, 토큰·세션과 관리자 인증 |
| `src/users` | 사용자 프로필, 저장소와 계정 관리 |
| `src/database` | Drizzle 스키마·연결·ALS 트랜잭션 |
| `src/hanbis` | 매장 조회·등록·수정 |
| `src/menus` | 날짜별 식단 조회·등록·삭제 |
| `src/uploads` | R2 객체 업로드와 사전 서명 URL 발급 |
| `src/og` | Pretendard 기반 OG 생성과 캐시 |
| `src/health` | DB 상태 점검 |
| `drizzle` | 마이그레이션 SQL과 스키마 기록 |
| `test` | PostgreSQL HTTP 통합 테스트와 테스트 준비 코드 |

`R2Storage.putObject`는 객체 키, 본문, 콘텐츠 타입과 선택적인 캐시 정책을 받습니다. PNG 형식과 OG 캐시 정책은 `MenuOgService`에서 지정합니다.

## 검증

```sh
pnpm --filter @hanbis/api typecheck
pnpm --filter @hanbis/api lint
pnpm --filter @hanbis/api test
pnpm --filter @hanbis/api test:e2e
```

통합 테스트는 Testcontainers로 PostgreSQL을 생성·종료합니다. Docker 호환 엔진이 실행 중이어야 합니다. R2 요청은 테스트 대역을 사용합니다.

[개발 규칙](AGENTS.md)과 [API 사용 예시](../../README.md)를 참고하세요.

## 사용자 인증

| 경로 | 기능 |
| --- | --- |
| `POST /api/v1/auth/signup/send-email-verification` | 가입 인증 코드 요청 |
| `POST /api/v1/auth/signup/verify-email-code` | 코드 검증 및 5분 가입 검증 토큰 발급 |
| `POST /api/v1/auth/signup/complete` | 검증 토큰, 닉네임, 비밀번호로 가입 완료 |
| `POST /api/v1/auth/login` | 이메일·비밀번호 로그인 |
| `POST /api/v1/auth/refresh` | refresh token 회전 |
| `POST /api/v1/auth/logout` | 현재 세션 종료, Bearer access token 필요 |
| `GET /api/v1/users/:id` | 경로 사용자 ID가 인증된 사용자와 일치할 때 프로필 조회 |

애플리케이션 API 경로는 모두 `/api/v1`로 시작합니다. 운영 상태 확인용 `/health`만 이 접두사에서 제외합니다. 사용자 ID는 양의 PostgreSQL `bigint`이며 로그인 사용자가 경로의 ID와 다르면 조회를 거부합니다.

가입 코드 요청은 계정 존재 여부와 관계없이 같은 응답을 돌려줍니다. 새 이메일 소유권 확인이 끝난 경우에만 계정을 만들며, 이미 등록된 계정은 가입으로 덮어쓰지 않습니다. 이메일 소유권 확인 시각이 없는 계정은 환경에 관계없이 로그인·토큰 갱신·보호 API 접근이 거부됩니다. 새 전방 마이그레이션은 기존 계정의 확인 시각을 `NULL`로 둡니다. 개발 DB에서 기존 계정 하나를 확인 처리할 때는 아래 쿼리를 대상 사용자 ID에 한해 직접 실행합니다.

```sql
UPDATE users
SET email_verified_at = now()
WHERE id = 123
  AND email_verified_at IS NULL
  AND withdrawn_at IS NULL;
```

`securityStamp`는 기존 인증을 무효화하기 위한 사용자별 정수 버전 카운터이며 0에서 시작합니다. 발급한 JWT의 서명된 `stamp` 클레임과 Redis 세션에 값을 복사하고, 보호 API 접근과 토큰 갱신 시 DB의 현재 값과 비교하고 값이 다르면 요청을 거부합니다. JWT 서명 키는 이 카운터와 별개입니다. 가입 이메일 확인은 아직 사용자 ID와 스탬프가 없는 상태로 진행합니다.

비밀번호는 NFC 정규화 후 Argon2id PHC 형식으로 저장합니다. access·refresh JWT는 서로 다른 서명 키를 사용하며 refresh token은 Redis 세션에서 한 번만 회전할 수 있습니다. 인증 이메일은 Resend를 사용하고 코드는 16바이트 난수를 Base64url로 인코딩한 대소문자 구분 22자 문자열입니다. Redis에는 목적, 이메일, 코드를 합친 값의 SHA-256 digest를 보관합니다. 인증·사용자 응답에는 `Cache-Control: private, no-store`를 적용합니다.
