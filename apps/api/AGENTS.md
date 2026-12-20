# API 작업 규칙

- 기능을 추가할 때 설치된 Nest 패키지와 [공식 문서](https://docs.nestjs.com/llms.txt)를 먼저 확인한다.
- 개발 실행과 빌드는 Nest CLI, 테스트는 Vitest, 타입 검사는 TypeScript, 린트는 Oxlint와 ESLint를 사용한다.

## 상세 지침

작업에 해당하는 문서를 읽는다.

- [코드 가독성과 명명](../../docs/common-code-style.md) — 인자 객체, 인라인 타입, 주석, DI 이름.
- [계층과 모듈 구성](../../docs/backend-architecture.md) — 3티어, 자원별 모듈, 서비스 간 의존, DI, 설정.
- [데이터 모델과 레포지토리](../../docs/backend-repository.md) — 정규화, bigint, DB FK 금지, 1테이블 1레포지토리, 조인, 검색·페이지네이션.
- [트랜잭션과 외부 I/O](../../docs/backend-transaction.md) — ALS, 롤백, 참조 정합성, R2, 운영 도구.
- [HTTP API와 DTO](../../docs/backend-api.md) — 버전, 날짜 쿼리, contracts, Zod, 인가, 캐시.
- [인증과 Redis](../../docs/backend-auth-redis.md) — 비밀번호, securityStamp, Lua, TTL, JTI.
- [API 개발과 테스트](../../docs/backend-testing.md) — ESM, 린트, Vitest, Testcontainers.

## 검증

저장소 루트에서 `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm build`를 실행한다. 통합 테스트에는 Testcontainers를 사용한다.
