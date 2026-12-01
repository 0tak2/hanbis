# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (3000 by default), `src/app.module.ts` is the root module that imports the others, and `AppController` and `AppService` are samples. Unit tests sit beside the code as `*.spec.ts` and the e2e test is in `test/`; Vitest runs them (`npm test`, `npm run test:e2e`).

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.

## Production data: NestJS Observe

This app's production telemetry - traces, errors, logs and metrics - goes to [NestJS Observe](https://observe.nestjs.com). Until `ObserveModule` is registered in `src/app.module.ts`, nothing is sent: `npx @nestjs/observe link` sets it up in one step - it installs `@nestjs/observe`, wires it into the app, and writes the key pair (`OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`) to `.env`.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.

# API 작업 규칙

- PostgreSQL/RDS를 MongoDB처럼 문서 저장소로 사용하지 않는다. 반복 값과 독립된 관계는 자식 테이블로 정규화하며 배열·JSON 컬럼에 몰아넣지 않는다. API 배열은 정렬된 조회 결과로 조립한다.
- 자원별 하위 디렉터리와 Nest 서브모듈을 만든다. 관리자 전용 엔드포인트는 각 자원 모듈의 `*-admin.controller.ts`에 두며 통합 Admin 모듈/컨트롤러에 모으지 않는다.
- 클래스 의존성은 `@Injectable()`과 생성자 타입 메타데이터로 자동 주입한다. `@Inject()`는 별도 토큰이 필요한 경우에만 사용한다. 개발 실행도 메타데이터를 보존하는 TypeScript 컴파일을 사용한다.
- 환경 설정은 Zod 검증을 거친 Nest `ConfigService`로 주입한다. import 시 `process.env`를 읽어 전역 설정 객체를 만들지 않는다.
- API 날짜 필터는 라우트 경로 대신 `?date=YYYY-MM-DD` 쿼리 파라미터를 사용한다.
- 메서드 사이에 빈 줄을 둔다. 여는 중괄호는 선언·제어문과 같은 줄에 두는 기본 JS(1TBS) 스타일을 사용한다. 본문과 닫는 중괄호는 별도 줄에 둔다. ESLint 규칙을 유지한다.
- Nest CLI 기본 Vitest로 자원별 서비스 스펙을 작성하고, 컨트롤러는 Testcontainers PostgreSQL을 사용하는 HTTP e2e 테스트로 검증한다. 모든 테스트 케이스 이름은 한국어로 작성한다. e2e는 외부 DB를 초기화하지 않고 테스트 전용 컨테이너를 생성·종료한다.
- Controller → Service → Repository 3티어 구조를 지킨다. 컨트롤러는 HTTP 처리와 Zod 검증만 담당한다.
- DTO는 Zod 스키마를 단일 기준으로 정의한다. 타입은 `z.infer`로 얻으며 공유 contracts 인터페이스를 `extends`한다. `class-validator`는 금지한다.
- 업무 규칙, 참조 정합성, 여러 레포지토리의 조합과 트랜잭션 경계는 서비스가 담당한다. 두꺼운 서비스는 허용한다.
- 일반 레포지토리는 테이블당 하나이며 테이블 하나만 접근한다. 다른 레포지토리 호출이나 업무 흐름을 넣지 않는다.
- 조인이 필요한 조회만 목적별 `*.join-repository.ts`로 분리한다. 조인 레포지토리도 업무 규칙과 트랜잭션 경계를 소유하지 않는다.
- 모든 PK와 관계 ID는 PostgreSQL bigint다. JSON에서는 10진수 문자열을 사용한다. UUID는 사용하지 않는다.
- **DB 외래 키 제약은 금지한다.** Drizzle `.references()`, `foreignKey()`, SQL `FOREIGN KEY`, DB cascade에 의존하지 않는다. 관계 ID 존재 확인과 관련 변경·삭제의 정합성은 서비스에서 트랜잭션으로 보장한다. 논리적 관계용 컬럼과 인덱스는 허용한다.
- 서비스는 `DrizzleDbProvider.withTransaction(async () => { ... })`으로 트랜잭션을 시작한다. 레포지토리는 매 호출마다 `provider.db`를 사용한다. 서비스·컨트롤러에서 SQL을 실행하지 않는다.
- 중첩 트랜잭션은 기존 트랜잭션에 합류한다. 내부 실패를 catch해도 최종 커밋은 거부한다. 콜백 내 비동기 작업은 모두 await한다.
- R2 통신과 PNG 생성은 DB 트랜잭션 밖에서 수행한다. 인프라 어댑터는 DB 업무 로직을 가지지 않는다.
- contracts는 도메인 subpath로 직접 import한다. 배럴 export는 금지한다.
- 서버는 스크래핑·OCR·스케줄링 및 런타임 파일 저장을 하지 않는다. 운영자가 확정한 식단 내용을 재추론하지 않는다.

```ts
return this.database.withTransaction(async () => {
  const hanbi = await this.hanbis.findById(hanbiId, true);
  if (!hanbi) {
    throw new NotFoundException();
  }
  return this.menus.upsert(hanbiId, date, input);
});
```

검증: `pnpm typecheck`, `pnpm lint`, `pnpm test`, Testcontainers를 사용하는 `pnpm test:integration`, `pnpm build`.
