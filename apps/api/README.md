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

## 계정 인증 및 사용자 API

모든 애플리케이션 API는 `/api/v1`을 사용하며, 운영 상태 확인용 `/health`만 접두사에서 제외합니다. `/api/v1/auth/*`와 `/api/v1/users/:id`의 변경 요청은 `SITE_URL`과 정확히 같은 `Origin`을 요구합니다. 본문이 있는 요청은 JSON을 사용합니다. 인증 결과는 쿠키가 아니라 JSON으로 반환합니다. 브라우저 클라이언트는 `tokens.accessToken`과 `tokens.refreshToken`을 `localStorage`에 저장하고, access token은 `Authorization: Bearer` 헤더에, refresh token은 `/api/v1/auth/refresh` 본문에 넣습니다. access token 유효 시간은 5분, refresh token은 발급 후 최대 7일입니다. 토큰을 HTML·로그·URL에 출력하지 마세요.

| 요청 | 성공 응답 |
| --- | --- |
| `POST /api/v1/auth/signup/send-email-verification` `{ email }` | 200, 이메일 발송 여부를 공개하지 않는 `{ message }` |
| `POST /api/v1/auth/signup/verify-email-code` `{ email, code }` | 200, `{ verificationToken }` |
| `POST /api/v1/auth/signup/complete` `{ verificationToken, nickname, password }` | 201, `{ user, tokens }` |
| `POST /api/v1/auth/login` `{ email, password }` | 200, `{ user, tokens }` |
| `POST /api/v1/auth/refresh` `{ refreshToken }` | 200, 새 `{ accessToken, refreshToken, accessTokenExpiresAt, refreshTokenExpiresAt }` |
| `POST /api/v1/auth/logout` | 204, Bearer access token 필요 |
| `POST /api/v1/auth/password-reset/send-email-verification`, `/verify-email-code`, `/complete` | 200, 200, 204 순서 |
| `POST /api/v1/auth/recovery/send-email-verification`, `/verify-email-code`, `/complete` | 200, 200, 200; 복구 완료 시 `{ user, tokens }` |
| `GET /api/v1/users/:id` | 200, 현재 사용자 프로필 |
| `PATCH /api/v1/users/:id` `{ nickname }` | 200, 변경된 프로필 |
| `POST /api/v1/users/:id/password` `{ currentPassword, newPassword }` | 204 |
| `DELETE /api/v1/users/:id` `{ currentPassword }` | 204 |
| `POST /api/v1/admin/users/purge` | 관리자 키 필요, 200 `{ deletedCount, nextCursor }` |

사용자 경로의 `:id`는 로그인 응답의 `user.id`입니다. ID 형식이 잘못되면 400, 인증 정보가 없거나 유효하지 않으면 401, 다른 사용자의 ID를 지정하면 403을 반환합니다.

가입은 코드 요청 → 코드 확인 → 검증 토큰과 닉네임·비밀번호를 제출하는 순서입니다. 이메일 요청의 메시지는 계정 존재 여부와 관계없이 같고, 이메일 코드는 대소문자를 구분하는 22자 Base64url 문자열이며 10분, 검증 토큰은 5분 동안 사용할 수 있습니다. 비밀번호 재설정의 각 본문은 순서대로 `{ email }`, `{ email, code }`, `{ verificationToken, newPassword }`입니다. 계정 복구도 같은 본문 순서이며 복구 요청은 탈퇴 계정만, 비밀번호 재설정은 확인된 활성 계정만 처리합니다. 복구 완료 시 새 보안 스탬프로 로그인 상태를 발급합니다. 탈퇴 후 정리는 자동으로 실행하지 않습니다.

이메일 소유권 확인 시각이 없는 계정은 환경에 관계없이 로그인·토큰 갱신·보호 API 접근이 거부됩니다. 전방 마이그레이션은 기존 계정의 확인 시각을 `NULL`로 둡니다. 개발 DB의 기존 계정 하나를 확인 처리하려면 대상 사용자 ID로 범위를 제한해 아래 쿼리를 직접 실행합니다.

```sql
UPDATE users
SET email_verified_at = now()
WHERE id = 123
  AND email_verified_at IS NULL
  AND withdrawn_at IS NULL;
```

`securityStamp`는 기존 인증을 무효화하기 위한 사용자별 정수 버전 카운터이며 0에서 시작합니다. JWT의 서명된 `stamp` 클레임과 Redis 세션에 값을 복사하고, DB의 현재 값과 다르면 보호 API 접근과 토큰 갱신을 거부합니다. 비밀번호 재설정·계정 복구 코드와 검증 토큰에도 사용자 ID와 당시 값을 연결합니다. 계정 작업을 완료할 때 DB 값과 다르면 검증 토큰을 거부합니다.

비밀번호 변경·재설정, 탈퇴, 복구 시 카운터를 1 증가시켜 이전 값으로 발급한 JWT와 Redis 세션을 무효화합니다. 계정에 연결된 이메일 코드와 검증 토큰은 완료 시 값이 다르면 거부합니다. 무효화된 Redis 세션과 검증 상태는 각 TTL에 따라 만료됩니다. 닉네임 수정과 비밀번호 해시 재계산은 카운터를 올리지 않습니다. JWT 서명 키 교체와는 별개입니다.

비밀번호는 NFC 정규화 후 15~128 Unicode 코드 포인트이고, Argon2id PHC 형식(`memoryCost=65536 KiB`, `timeCost=3`, `parallelism=4`)으로 저장합니다. Argon2가 해시마다 임의 salt를 생성하고 PHC 문자열에 salt·매개변수·해시를 함께 담으므로 별도 salt 키나 평문 비밀번호를 저장하지 않습니다. 닉네임은 NFC 정규화와 앞뒤 공백 제거 후 1~30 Unicode 코드 포인트입니다. JWT 페어는 응답 JSON 이외의 쿠키로 저장되지 않습니다. 현재 비밀번호 오류는 400, 인증 누락·만료는 401, Redis 인증 작업 장애는 503입니다.

다음 예제에서 `API_URL`은 API origin, `SITE_URL`은 브라우저 웹 origin, `ACCESS_TOKEN`은 로그인 응답의 access token입니다.

```sh
curl --fail-with-body -X POST "$API_URL/api/v1/auth/login" \
  -H "Origin: $SITE_URL" \
  -H 'Content-Type: application/json' \
  -d '{"email":"user@example.com","password":"사용자가 입력한 비밀번호"}'

curl --fail-with-body -X POST "$API_URL/api/v1/auth/signup/send-email-verification" \
  -H "Origin: $SITE_URL" \
  -H 'Content-Type: application/json' \
  -d '{"email":"new-user@example.com"}'

curl --fail-with-body -X POST "$API_URL/api/v1/auth/signup/verify-email-code" \
  -H "Origin: $SITE_URL" \
  -H 'Content-Type: application/json' \
  -d '{"email":"new-user@example.com","code":"<이메일로 받은 22자 코드>"}'

curl --fail-with-body -X POST "$API_URL/api/v1/auth/signup/complete" \
  -H "Origin: $SITE_URL" \
  -H 'Content-Type: application/json' \
  -d '{"verificationToken":"<verify 응답의 verificationToken>","nickname":"새 사용자","password":"사용자가 정한 15자 이상 비밀번호"}'

USER_ID='<로그인 응답 user.id>'

curl --fail-with-body "$API_URL/api/v1/users/$USER_ID" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

curl --fail-with-body -X POST "$API_URL/api/v1/auth/refresh" \
  -H "Origin: $SITE_URL" \
  -H 'Content-Type: application/json' \
  -d '{"refreshToken":"로그인 응답의 refreshToken"}'

curl --fail-with-body -X POST "$API_URL/api/v1/auth/logout" \
  -H "Origin: $SITE_URL" \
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

curl --fail-with-body -X DELETE "$API_URL/api/v1/users/$USER_ID" \
  -H "Origin: $SITE_URL" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"currentPassword":"현재 비밀번호"}'

curl --fail-with-body -X POST "$API_URL/api/v1/admin/users/purge" \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"withdrawnBefore":"2025-01-01T00:00:00.000Z","limit":100}'
```

탈퇴 계정 정리는 관리자가 임의로 정한 `withdrawnBefore`보다 오래된 행만 지웁니다. 기본 100개씩 처리하고 응답의 `nextCursor`를 다음 요청의 선택 필드로 전달할 수 있으며 최대 `limit`은 500입니다. 과거 계정 복구 요구 기간을 서버가 정하지 않으며 고정 14일 규칙, 스케줄러는 없습니다.

### 인증 환경 변수

| 변수 | 용도 |
| --- | --- |
| `AUTH_ACCESS_TOKEN_SECRET` | access JWT 서명 키 |
| `AUTH_REFRESH_TOKEN_SECRET` | refresh JWT 서명 키 |
| `AUTH_ISSUER`, `AUTH_AUDIENCE` | JWT 발급자·대상 검증 값 |
| `REDIS_URL` | 세션·검증 토큰·요청 제한 상태를 담는 전용 Redis |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend 이메일 발송 키와 발신자 |
| `SITE_URL` | 사용자 요청의 정확한 브라우저 Origin |
| `NODE_ENV` | 설정 검증 및 런타임 환경 |

인증 코드 자체는 저장하지 않고 목적, 이메일, 코드를 합친 값의 SHA-256 digest를 Redis에 보관합니다.

Redis 연결은 인증 기능이 처음 사용할 때 지연 연결됩니다. 운영 Compose는 API 시작 전에 Redis healthcheck를 기다리지만 API의 `/health`는 PostgreSQL만 검사합니다. Redis가 실행 중이지 않으면 인증 흐름은 503으로 실패하고, DB health 응답만으로 Redis 상태를 판정할 수 없습니다. 설정과 운영 준비는 [운영 배포 절차](../../ops/deploy.md)를 따르세요.

## 디렉터리

| 경로 | 역할 |
| --- | --- |
| `src/auth` | 이메일 인증, 토큰·세션과 관리자 인증 |
| `src/users` | 사용자 프로필, 계정 수명 주기와 관리자 계정 정리 |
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
