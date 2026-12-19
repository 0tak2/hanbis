# hanbis 웹

Next.js App Router와 Astryx로 구성한 식단 조회 화면입니다. 오늘 식단, 매장별 이력, 날짜별 상세와 공유 메타데이터를 제공합니다.

## 실행

명령은 저장소 루트에서 실행합니다. `apps/web/.env.local`에 API 주소와 외부 공개 주소를 설정합니다.

```dotenv
API_INTERNAL_URL=http://127.0.0.1:4000
NEXT_PUBLIC_API_URL=http://127.0.0.1:4000
SITE_URL=http://localhost:3000
```

```sh
pnpm install --frozen-lockfile
pnpm --filter @hanbis/web dev
```

웹 주소는 [http://localhost:3000](http://localhost:3000)입니다. 관리자 키와 R2 인증 정보는 API 서버에만 설정합니다. 브라우저는 `NEXT_PUBLIC_API_URL`의 API를 직접 호출합니다. 운영 빌드에서는 이 값을 설정하지 않고 동일 origin의 `/api/v1/*` 경로를 사용합니다. Nginx가 이 요청을 API로 전달합니다. `NEXT_PUBLIC_API_URL`은 빌드 시 결정됩니다.

## 화면과 데이터

- `/`: 오늘 식단과 매장 목록
- `/hanbis/:id`: 매장 정보와 식단 이력
- `/hanbis/:id/menus/:date`: 날짜별 식단·사진·공유 정보
- `/login`, `/signup`: 이메일 인증을 포함한 로그인과 회원가입
- `/password-reset`, `/recovery`: 이메일 인증을 포함한 비밀번호 재설정과 탈퇴 계정 복구
- `/account`: 닉네임 변경, 비밀번호 변경, 계정 탈퇴

Cache Components와 Partial Prefetching을 사용합니다. 식단은 `connection()` 이후 요청마다 조회하고, 공유 크롤러에는 초기 HTML에 OG 메타데이터를 포함해 응답합니다.
인증 토큰은 access·refresh pair 하나를 `hanbis.auth.v1` 키로 브라우저 `localStorage`에 저장합니다. 인증 요청은 중앙 API 모듈을 통해 보내며, 사용자 전용 React Query 캐시는 로그인 세션 단위로 분리합니다. 이메일 검증 토큰은 인증 흐름이 진행되는 동안 메모리에만 유지합니다. 가입·비밀번호 재설정·계정 복구는 `send-email-verification`으로 메일을 요청하고 대소문자를 구분하는 22자 코드를 `verify-email-code`로 검증한 뒤 `complete`로 완료합니다.

## 빌드와 검증

```sh
pnpm --filter @hanbis/web typecheck
pnpm --filter @hanbis/web lint
pnpm --filter @hanbis/web build
pnpm --filter @hanbis/web start
```

웹 회귀 테스트는 저장소 루트에서 `pnpm test:web`으로 실행합니다. 테스트는 로컬 API 대역 주소를 사용하여 웹을 빌드한 뒤 Playwright Chromium으로 실행합니다.

[화면 개발 규칙](AGENTS.md)과 [전체 실행 안내](../../README.md)를 참고하세요.
