# Next.js와 API 통신

## 개요

- Next.js App Router, TypeScript, React를 사용한다. 해당 기능 작업 전에 설치된 `node_modules/next/dist/docs/`의 문서와 변경 사항을 확인한다.
- Cache Components와 Partial Prefetching을 유지한다. 요청 시점에 필요한 데이터는 `connection()` 이후 조회하고 로딩 경계 안에서 처리한다.
- 프론트엔드 서버에서 캐싱해야 하는 경우를 제외하고 Next.js API Route Handler나 rewrite를 API 프록시로 사용하지 않는다. 브라우저의 API 요청은 운영 Nginx 또는 로컬 API 주소를 통해 직접 전달한다.
- API 경로는 `/api/v1`을 사용하며 날짜 필터를 쿼리로 전달한다. 공유 contracts 및 DTO는 [HTTP API와 DTO](backend-api.md)를 따른다.
- 공유 페이지의 대표 주소와 OG 메타데이터를 서버에서 만든다. 날짜별 식단 페이지는 해당 날짜의 식단 OG 이미지를 제공한다.
- 관리자 키와 R2 인증 정보는 웹 환경 변수나 클라이언트 코드에 넣지 않는다. 내부 API 주소는 서버 전용으로 사용한다.

## 이유

Next.js의 서버 렌더링 및 미리 읽기 동작을 유지하면서 요청 시점에 결정되는 데이터를 읽어야 최신 식단이 표시되고 로딩 경계가 올바르게 동작한다. 단순 프록시가 중간에 추가되면 요청 경로, 오류 전달, 캐시 정책과 인증 전달을 중복 관리해야 한다. 공유 크롤러는 페이지의 초기 HTML에서 읽을 수 있는 OG 메타데이터가 필요하다.

## Bad practice

- Cache Components를 끄거나, 요청마다 필요한 데이터 조회를 요청 시점 및 로딩 경계와 무관하게 실행한다.
- 모든 백엔드 요청에 `/api/proxy` Route Handler를 추가하고 Next.js 서버로 우회시킨다.
- `NEXT_PUBLIC_ADMIN_API_KEY`로 관리자 키를 브라우저에 노출한다.
- `?date=` 대신 날짜를 API 경로에 추가하고, `useEffect`에서 클라이언트가 OG 메타 태그를 변경한다.

## Good practice

[서버 API 헬퍼](../apps/web/src/lib/api.ts)는 `server-only` 모듈에서 요청 시점을 보장하고 내부 API 주소로 최신 데이터를 조회한다.

```ts
await connection();
const response = await fetch(`${apiInternalUrl}/api/v1/hanbis?date=${date}`, {
  cache: 'no-store',
});
```

App Router의 로딩 경계를 사용하고, 브라우저는 [browserApiUrl](../apps/web/src/lib/browser-api.ts)를 통해 `/api/v1/...` 경로로 직접 호출한다. 개인화된 식단과 즐겨찾기는 사용자 세션의 쿼리로 요청한다. 서버의 공개 조회에 개인별 토큰을 섞지 않는다.

공유 페이지의 metadata 또는 `generateMetadata`에서 canonical URL과 해당 식단의 OG 이미지를 만들며 서버가 렌더링한다. 식단의 OG 이미지를 생성하는 [백엔드 OG 렌더러](../apps/api/src/og/og-renderer.ts)는 한글 글꼴로 Pretendard를 사용한다.

관련 리뷰 [PR #2 날짜 쿼리](https://github.com/0tak2/hanbis/pull/2#discussion_r4755276480), [OG 글꼴](https://github.com/0tak2/hanbis/pull/2#discussion_r4755326156), [PR #11 API 버전](https://github.com/0tak2/hanbis/pull/11#issuecomment-7672608978), Codex 첫 릴리즈 및 CLI 재초기화 작업 세션.
