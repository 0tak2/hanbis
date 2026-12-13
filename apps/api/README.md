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
| `POST /api/auth/signup/request` | 가입 인증 코드 요청 |
| `POST /api/auth/signup/verify` | 코드 검증 및 5분 가입 검증 토큰 발급 |
| `POST /api/auth/signup/complete` | 검증 토큰, 닉네임, 비밀번호로 가입 완료 |
| `POST /api/auth/login` | 이메일·비밀번호 로그인 |
| `POST /api/auth/refresh` | refresh token 회전 |
| `POST /api/auth/logout` | 현재 세션 종료, Bearer access token 필요 |
| `GET /api/users/me` | 인증 사용자 프로필 조회 |

가입 코드 요청은 계정 존재 여부와 관계없이 같은 응답을 돌려줍니다. 신규 이메일은 인증 후 계정을 만들고, 개발 중 직접 생성된 미인증 활성 계정은 이메일 인증 토큰과 새 닉네임·비밀번호를 제출하면 같은 계정으로 승계합니다. 검증된 계정이나 탈퇴 계정은 재가입을 허용하지 않습니다. 승계 과정에서 보안 스탬프 값을 올려 기존 access·refresh 토큰을 거부합니다.

토큰에는 발급 당시 계정 상태를 나타내는 보안 스탬프를 서명하며, 요청 때 DB·세션 값과 비교해 상태 변경 후 기존 토큰을 거부합니다.

비밀번호는 NFC 정규화 후 Argon2id PHC 형식으로 저장합니다. access·refresh JWT는 서로 다른 서명 키를 사용하며 refresh token은 Redis 세션에서 한 번만 회전할 수 있습니다. 인증 이메일은 Resend를 사용하고 코드는 Redis에서 HMAC digest로 보관합니다. 인증·사용자 응답에는 `Cache-Control: private, no-store`를 적용합니다.
