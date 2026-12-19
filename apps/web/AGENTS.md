# 웹 작업 규칙

## 기본 구성

- Next.js App Router·TypeScript·React·Astryx를 사용한다.
- 애플리케이션 코드에서 React의 `useEffect`는 사용하지 않는다. 렌더링 시 계산, 이벤트 핸들러, 쿼리 및 mutation, `useSyncExternalStore`로 상태와 외부 구독을 처리한다. 린트에서 `useEffect` 사용을 경고한다.
- 작업 전 `node_modules/next/dist/docs/`에서 해당 기능의 문서와 변경 사항을 확인한다. 경로는 이 앱 디렉터리를 기준으로 찾는다.
- Cache Components와 Partial Prefetching을 유지한다. 요청 시점에 필요한 데이터는 `connection()` 이후 조회하고 로딩 경계 안에서 처리한다.
- 프런트엔드 서버에서 캐싱해야 하는 경우를 제외하고 Next.js API Route Handler나 rewrite를 API 프록시로 사용하지 않는다. 브라우저의 백엔드 요청은 운영 Nginx 또는 로컬 API 주소를 통해 직접 전달한다.
- API 날짜 필터는 쿼리로 전달한다. 공유 페이지의 대표 주소와 OG 메타데이터는 서버에서 만든다.
- 관리자 키와 R2 인증 정보를 웹 환경 변수나 클라이언트 코드에 넣지 않는다.
- 한국어 작업 규칙을 유지하도록 Next의 `agentRules` 자동 생성은 끈다.

<!-- ASTRYX:START -->

## 화면 구성

- Astryx 명령은 이 앱에서 `pnpm exec astryx <명령>`으로 실행한다. 현재 버전은 `0.7.17`이다.
- 전역 스타일에서 `@astryxdesign/core/reset.css`, `@astryxdesign/core/astryx.css`를 불러온다.
- 새 화면은 `astryx build "화면 설명"`으로 템플릿을 찾고 `astryx template <이름> <경로>`로 생성한다. 기본 틀·간격·여백을 유지하며 내용을 채운다.
- 기존 화면은 템플릿을 다시 생성하지 않고 현재 구역 안에서 수정한다.
- 컴포넌트 사용 전 `astryx component <이름>`으로 속성을 확인한다. 필요한 구성 예시는 `astryx template <블록 이름>`으로 읽는다.
- 버튼·배지·탭 등의 문구는 `label`, `Text`·`Heading`·`Link`의 내용은 자식 요소로 전달한다. 불리언 속성은 `isOpen`, `isDisabled` 형태이며 입력은 `value`와 `onChange`를 함께 사용한다.
- 일반 화면의 배치와 간격에는 Astryx 컴포넌트를 사용하고 `div`·`span`을 추가하지 않는다. OG 이미지 응답은 별도 렌더러를 사용한다.
- 템플릿의 틀을 바꾸기 전 `astryx docs layout`을 읽는다.
- 밀집된 데이터는 표나 목록의 행으로 표시한다. 목록 전체를 카드로 감싸지 않고 배지는 개수 표시에 사용한다.

## 스타일과 테마

- 컴포넌트 속성을 먼저 사용하고, 필요할 때 색상·간격·모서리 토큰을 사용한다. 고정 색상값·픽셀값·추가 CSS로 개별 화면을 덮어쓰지 않는다.
- StyleX나 Tailwind 변환기를 별도로 구성하지 않았으므로 관련 유틸리티 클래스를 직접 사용하지 않는다. 필요한 경우 `astryx docs styling-overview`를 먼저 확인한다.
- 색상·글꼴·모서리·간격과 공통 부위의 스타일은 테마에서 변경한다. `:root`를 덮어쓰거나 화면마다 같은 보정을 반복하지 않는다.
- 테마 변경은 `astryx experimental theme editor`를 우선 사용한다. `editor new <이름> --like neutral`, `editor set`, `editor how`로 설정하고 `astryx theme add <이름>`으로 연결한다.
- 테마 수정 후 `editor show <이름> --png`로 만든 이미지를 열어 확인한다. 코드에서 수정할 때는 가져온 테마를 확장한다.
- 빌드 완료 전 `astryx doctor --built src`를 실행하고 실패 항목을 수정한다. 직접 추가한 HTML 요소·CSS·고정 색상·픽셀값도 점검한다.
- 의존성을 올릴 때는 `astryx upgrade --from <이전 버전> --apply`를 확인한다. 명령과 문서 목록은 `astryx help`, `astryx docs`에서 찾는다.

<!-- ASTRYX:END -->
