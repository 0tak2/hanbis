# HTTP API와 DTO

## 개요

- 공개 및 관리자 API는 `/api/v1` 하위에 배치한다. API의 날짜 필터는 `?date=YYYY-MM-DD` 쿼리 파라미터로 전달한다.
- `packages/contracts`는 도메인별 파일 및 subpath로 직접 import한다. 배럴 export는 금지한다. 백엔드와 웹은 공유 contracts 인터페이스를 `extends`하는 DTO를 정의한다. 백엔드에서는 Zod 스키마를 단일 기준으로 사용하고 타입은 `z.infer`로 얻는다. `class-validator`는 사용하지 않는다.
- 인증과 요청 단위 인가는 서비스의 업무 로직에 진입하기 전에 가드 및 컨트롤러에서 끝낸다. 인증 사용자의 ID와 라우트의 사용자 ID를 컨트롤러에서 비교하고 권한이 없으면 HTTP 403으로 응답한다. 기존 `requireOwnUserId`를 활용한다.
- 요청의 `Authorization`에 따라 응답이 달라지는 엔드포인트에는 `Vary: Authorization`을 설정한다. 인증 요청 및 개인화 응답은 `Cache-Control: private, no-store`로 공유 캐싱을 방지한다. 비로그인 공개 응답의 기존 캐시 정책은 유지한다.

## 이유

일관된 버전 경로는 API 변경 범위를 식별할 수 있게 하고, 날짜 쿼리는 자원 식별자와 필터의 의미를 구분한다. 도메인별 contracts와 Zod 기반 DTO를 사용하면 API 양쪽의 형식과 런타임 검증이 서로 어긋날 가능성을 줄일 수 있다.

요청 경계에서 사용자의 리소스 접근 권한을 확인하면 서비스가 권한을 확인하지 않은 입력으로 호출되는 것을 줄일 수 있다. 개인화된 응답이 공개 응답과 같은 URL을 사용하므로 HTTP 캐시가 인증 여부를 구분해야 한다.

## Bad practice

- `/api/hanbis/:id/menus/:date`, `/api/users/me`처럼 버전 규칙 또는 사용자 리소스의 ID 규칙을 우회한다.
- `@hanbis/contracts` 배럴에서 모든 타입을 가져오고 DTO 타입과 검증 데코레이터를 각각 유지한다.
- JWT 검증 이후 사용자 ID 소유권을 확인하지 않은 채 요청의 ID로 서비스를 호출한다. 공통 가드에서 URL 전체를 정규식으로 해석해 리소스 ID를 추출한다.
- 로그인 사용자에게 `isLiked`를 반환하는 오늘 식단을 모든 사용자에게 동일한 캐시 키와 정책으로 저장한다.

## Good practice

```http
GET /api/v1/hanbis/1/menus?date=2026-12-20
GET /api/v1/users/1/likes/hanbis?limit=20&cursor=42
```

```ts
import type { HanbiLikePage } from '@hanbis/contracts/hanbi';
import { z } from 'zod';

export const hanbiLikePageSchema = z.object({
  items: z.array(hanbiTodaySchema),
  nextCursor: idSchema.nullable(),
});

export interface HanbiLikePageDto extends HanbiLikePage, z.infer<typeof hanbiLikePageSchema> {}
```

컨트롤러에서 `AccessTokenGuard`를 적용하고 `const userId = requireOwnUserId(id, request)`로 ID를 검증한 후 서비스에 전달한다. 관리자 인증 가드는 자원별 관리자 컨트롤러에 적용한다. 인증을 통과한 뒤에도 변경 대상의 존재 여부나 업무 상태, 참조 정합성은 서비스에서 검증한다.

선택적 인증을 받는 오늘의 식단 엔드포인트는 [OptionalAuthNoStoreMiddleware](../apps/api/src/common/private-no-store.middleware.ts)에 따라 인증 여부가 다른 요청을 구분한다. `Vary: Authorization`은 모든 응답에 적용하고 `Authorization`이 포함된 요청은 `private, no-store`로 처리한다. 웹도 [세션별 쿼리 캐시](frontend-state.md)를 사용한다.

관련 리뷰 [PR #2 날짜 쿼리](https://github.com/0tak2/hanbis/pull/2#discussion_r4755276480), [PR #11 API 버전](https://github.com/0tak2/hanbis/pull/11#issuecomment-7672608978), [사용자 ID와 403](https://github.com/0tak2/hanbis/pull/11#discussion_r4904056044), [PR #23 컨트롤러 인가](https://github.com/0tak2/hanbis/pull/23#discussion_r4990652712), [PR #25 인증별 캐시](https://github.com/0tak2/hanbis/pull/25#discussion_r4990690450).
