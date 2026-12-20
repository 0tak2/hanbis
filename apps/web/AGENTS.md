# 웹 작업 규칙

- Next.js App Router·TypeScript·React·Astryx를 사용한다.
- 작업 전 이 앱 디렉터리의 `node_modules/next/dist/docs/`에서 해당 기능의 문서와 변경 사항을 확인한다.
- 한국어 작업 규칙을 유지하도록 Next의 `agentRules` 자동 생성은 끈다.

## 상세 지침

작업에 해당하는 문서를 읽는다.

- [코드 가독성과 명명](../../docs/common-code-style.md) — 인자 객체, 인라인 타입, 명명, 주석.
- [HTTP API와 DTO](../../docs/backend-api.md) — 버전, 날짜 쿼리, contracts, 사용자별 캐시.
- [Next.js와 API 통신](../../docs/frontend-next-api.md) — 서버 조회, 브라우저 API, Cache Components, Partial Prefetching, OG, 비밀값.
- [상태·쿼리·폼](../../docs/frontend-state.md) — useEffect 금지, React Query, 중앙 query key, 세션, RHF.

<!-- ASTRYX:START -->

## Astryx

- [화면 구성과 스타일](../../docs/frontend-ui.md) — 템플릿, 컴포넌트, 레이아웃, 테마, 토큰, UI 문구.
- Astryx 명령은 이 앱에서 `pnpm exec astryx <명령>`으로 실행한다. 현재 버전은 `0.7.17`이다.
- 빌드 완료 전 `pnpm exec astryx doctor --built src`를 실행하고 실패 항목을 수정한다.
- 의존성을 올릴 때는 `astryx upgrade --from <이전 버전> --apply`를 확인한다. 명령과 문서 목록은 `astryx help`, `astryx docs`에서 찾는다.

<!-- ASTRYX:END -->
