# 저장소 작업 규칙

- 웹에서 사용자에게 보이는 서비스명은 소문자 `hanbi` 또는 `한비`로 표기하고, 개별 식당은 `매장`, 메뉴 기록은 `식단`으로 표기한다.
- 문서는 한국어로 작성하고, 디자인 시스템 문서인 `design.md`는 영어로 작성한다. 과장된 수식과 상투적인 표현을 빼고 기능·절차·제약을 구체적으로 적는다.
- 운영 도구와 관련 테스트·의존성은 `ops/`, 개발 검증 스크립트는 `scripts/`에 둔다.

## 소스코드 작업 지침

작업에 해당하는 키워드의 상세 문서를 구현 및 리뷰 전에 읽는다. 백엔드와 프론트엔드에 걸친 변경에는 양쪽 문서를 적용한다.

### 공통

- [코드 가독성과 명명](docs/common-code-style.md) — 인자 객체, 인라인 타입, 변수명, 의존성 주입 이름, 불필요한 추상화·주석.

### 백엔드

- [계층과 모듈 구성](docs/backend-architecture.md) — Nest, Controller → Service → Repository, 자원별 모듈, 서비스 간 의존성, DI, ConfigService.
- [데이터 모델과 레포지토리](docs/backend-repository.md) — 정규화, bigint, DB FK 금지, 1테이블 1레포지토리, 조인 레포지토리, 연관관계 주인, 검색, 커서 페이징.
- [트랜잭션과 외부 I/O](docs/backend-transaction.md) — DrizzleDbProvider, ALS, 참조 정합성, 롤백, 행 잠금, R2, PNG, 운영 도구.
- [HTTP API와 DTO](docs/backend-api.md) — `/api/v1`, 날짜 쿼리, contracts, Zod, 인증·인가, `Authorization`, 캐시.
- [인증과 Redis](docs/backend-auth-redis.md) — NFC, Argon2id, securityStamp, 환경별 분기, Redis 명령, Lua, TTL, JTI.
- [API 개발과 테스트](docs/backend-testing.md) — Nest CLI, ESM, `.js` import, 린트, 1TBS, Vitest, 한국어 케이스명, Testcontainers.

### 프론트엔드

- [Next.js와 API 통신](docs/frontend-next-api.md) — App Router, Cache Components, Partial Prefetching, 서버 조회, 브라우저 API, OG, 비밀값.
- [상태·쿼리·폼](docs/frontend-state.md) — `useEffect` 금지, React Query, 중앙 query key, mutation, 세션 격리, RHF, `useSyncExternalStore`.
- [화면 구성과 스타일](docs/frontend-ui.md) — Astryx 템플릿, 컴포넌트 속성, 레이아웃, 디자인 토큰, 테마, 목록, UI 문구.

앱별 개발 및 검증 명령은 [API 작업 규칙](apps/api/AGENTS.md)과 [웹 작업 규칙](apps/web/AGENTS.md)을 참고한다.
