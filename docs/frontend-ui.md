# 화면 구성과 스타일

## 개요

- [디자인 시스템](../design.md)의 제품 디자인 원칙과 `apps/web/src/design-system/tokens.ts`의 토큰을 적용한다. 테마 변경 후 `apps/web`에서 `pnpm theme:build`, `pnpm theme:check`를 실행한다.
- Astryx의 컴포넌트와 템플릿을 이용해 화면을 구성한다. 전역 스타일에 `@astryxdesign/core/reset.css`, `@astryxdesign/core/astryx.css`를 불러온다.
- 새 화면은 `astryx build "화면 설명"`으로 템플릿을 찾고 `astryx template <이름> <경로>`로 생성한다. 기본 틀·간격·여백을 유지하며 내용을 채운다. 기존 화면은 현재 구성 안에서 수정한다.
- 컴포넌트 사용 전 `astryx component <이름>`으로 속성을 확인한다. 필요한 구성 예시는 `astryx template <블록 이름>`으로 읽는다. 템플릿의 틀을 바꾸기 전 `astryx docs layout`을 확인한다.
- 버튼·배지·탭의 문구는 `label`, `Text`·`Heading`·`Link`의 내용은 자식 요소로 전달한다. 불리언 속성은 `isOpen`, `isDisabled` 형태를 사용한다. 입력은 `value`와 `onChange`를 함께 사용한다.
- 일반 화면의 배치와 간격은 Astryx 컴포넌트로 구성하고 `div`·`span`을 추가하지 않는다. OG 이미지 응답은 별도 렌더러를 사용한다.
- 기본 컴포넌트 속성부터 사용하고 필요한 경우 색상·간격·모서리 토큰을 사용한다. 고정 색상·픽셀값·추가 CSS로 개별 화면을 덮어쓰지 않는다. StyleX나 Tailwind 변환기를 별도로 구성하지 않았으므로 해당 유틸리티 클래스를 직접 사용하지 않는다. 필요한 경우 `astryx docs styling-overview`를 먼저 확인한다.
- 색상·글꼴·모서리·간격과 공통 부위 스타일은 테마에서 변경한다. 밀집된 데이터는 표나 목록의 행으로 나타내고 목록 전체를 카드로 감싸지 않는다. 배지는 개수 표시에 사용한다.
- 웹에서 사용자에게 보여 주는 서비스명은 `hanbi` 또는 `한비`, 개별 식당은 `매장`, 메뉴 기록은 `식단`으로 표기한다. 안내 문구는 행동에 필요한 내용 중심으로 작성하며 같은 취지의 안내를 화면 곳곳에 반복하지 않는다.

## 이유

디자인 시스템의 속성, 템플릿 및 토큰을 사용해야 화면별 스타일 편차를 줄이고 테마 변경이 공통 컴포넌트에 반영된다. 표와 목록은 밀집된 정보의 항목을 쉽게 비교할 수 있다. 짧고 일관된 용어와 안내는 화면의 탐색 목적과 사용자 행동을 파악하기 쉽게 한다.

## Bad practice

```tsx
<div style={{ display: 'flex', gap: '13px', color: '#777777' }}>
  <span>한뷔 메뉴</span>
  <button disabled={pending}>저장</button>
</div>
```

새 CSS로 모든 화면에 같은 보정을 반복하거나 `:root`를 덮어쓰고, 기존 화면의 일부 변경에도 템플릿을 처음부터 다시 생성한다. 식단 여러 곳에 동일한 안내문을 추가한다.

## Good practice

```tsx
<HStack gap={2} hAlign="between" vAlign="center">
  <Heading level={2}>오늘의 식단</Heading>
  <Button label="저장" isDisabled={pending} />
</HStack>
```

컴포넌트 속성으로 배치하고 필요한 경우 테마 토큰을 활용한다. [HanbiMenuCard](../apps/web/src/components/hanbi-menu-card.tsx)의 `HStack`, `VStack`, `Heading`, `Text` 구성을 참고한다. 기존 화면 안에 필요한 내용과 동작을 추가하고 동일한 안내는 필요한 위치에 한 번만 표시한다.

테마를 바꿀 때는 `astryx experimental theme editor`를 우선 사용한다. `editor new <이름> --like neutral`, `editor set`, `editor how`로 설정하고 `astryx theme add <이름>`으로 연결한다. 테마 수정 후 `editor show <이름> --png`로 만든 이미지를 열어 확인하며, 코드에서 수정할 경우 가져온 테마를 확장한다.

명령은 `apps/web`에서 `pnpm exec astryx <명령>`으로 실행한다. 빌드 완료 전 `astryx doctor --built src`를 실행해 실패 항목 및 직접 추가한 HTML 요소·CSS·고정 색상·픽셀값을 점검한다.

관련 검토 Codex MVP 및 사용자 시스템 작업 세션의 안내 문구와 서비스명 요청, [PR #18](https://github.com/0tak2/hanbis/pull/18), 기존 웹 AGENTS.md의 Astryx 규칙.
