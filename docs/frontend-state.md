# 프론트엔드 상태·쿼리·폼

## 개요

- 애플리케이션 코드에서 React의 `useEffect`를 사용하지 않는다. 렌더링 시 계산, 이벤트 핸들러, React Query의 쿼리 및 mutation, `useSyncExternalStore`로 상태와 외부 구독을 처리한다. 린트의 `useEffect` 경고 규칙을 유지한다.
- API 조회 및 변경은 React Query로 관리한다. 쿼리 키는 `src/lib/query-keys.ts`에서 중앙 관리하고 도메인별로 조회·변경을 구성한다.
- 사용자별 쿼리 키에는 사용자 ID와 세션 ID를 포함한다. 로그아웃 또는 세션이 바뀔 때 이전 세션의 쿼리를 취소·제거하고, 지연된 응답을 새 세션 상태에 반영하지 않는다.
- JWT accessToken과 refreshToken은 기존 브라우저 인증 모듈로 관리하며 저장 위치는 localStorage다. 인증 상태 구독과 토큰 갱신 로직은 기존 헬퍼를 재사용한다.
- 로그인과 계정 관리 폼에는 React Hook Form을 사용한다. Astryx 제어 컴포넌트는 `Controller`와 연동한다.

## 이유

렌더링으로 계산할 수 있는 값을 상태에 복제하거나 효과로 상태를 맞추면 재렌더링과 동기화 오류가 발생할 수 있다. 서버 데이터는 하나의 쿼리 체계를 통해 조회, 변경 후 갱신, 취소와 페이징을 관리한다. 중앙 쿼리 키는 캐시 갱신 범위를 추적하기 쉬우며 세션별 키는 로그인 관계가 변경됐을 때 이전 사용자의 응답이 표시되는 것을 방지한다.

폼 라이브러리와 기존 검증 함수를 사용하면 입력 상태, 오류, 제출 흐름을 일관되게 구성할 수 있다.

## Bad practice

```tsx
const [items, setItems] = useState([]);
useEffect(() => {
  fetch('/api/v1/users/1/likes/hanbis')
    .then((response) => response.json())
    .then(setItems);
}, []);
```

개별 컴포넌트에서 `['likes']` 같은 임의의 쿼리 키를 만들어 조회하거나 전체 private 캐시를 사용자 구분 없이 사용한다. 즐겨찾기 변경 후 목록 리프레시를 화면마다 직접 구현하고, 토큰 변경 시 이전 사용자의 진행 중인 응답을 수용한다. 인증 폼마다 `useState`로 모든 필드 값과 오류 처리 흐름을 중복 구현한다.

## Good practice

```tsx
const { data, isPending } = useQuery({
  queryKey: [...queryKeys.private.todayMenus(userId, sessionId), date],
  queryFn: ({ signal }) => fetchTodayMenus({ date, signal }),
});
```

[중앙 query key](../apps/web/src/lib/query-keys.ts)를 사용한다. 즐겨찾기 목록의 cursor를 다음 페이지의 `pageParam`으로 연결하는 [useInfiniteQuery](../apps/web/src/lib/hanbi-likes-queries.ts) 구조와 mutation 성공 후 관련 캐시 갱신·무효화 방식을 따른다. 렌더링에 필요한 파생값은 쿼리 결과에서 계산한다.

인증 세션 변경 시 [Providers](../apps/web/src/app/providers.tsx)의 구독이 이전 세션의 쿼리를 취소하고 제거한다. 인증 상태는 기존 `useAuthSession`을 사용한다. 비밀번호 검증 시 [백엔드 NFC 정책](backend-auth-redis.md)과 일관된 프론트엔드 검증을 적용한다.

```tsx
const form = useForm<LoginFields>({ defaultValues: { email: '', password: '' } });
```

폼 제출은 `form.handleSubmit`에서 처리하고 서버 변경은 mutation에 연결한다. 외부 상태 구독은 `useSyncExternalStore`를 사용한다.

관련 검토 Codex 사용자 시스템 작업 세션의 React Query, 중앙 query key, RHF, JWT 브라우저 저장 요청과 [PR #14](https://github.com/0tak2/hanbis/pull/14), [PR #15](https://github.com/0tak2/hanbis/pull/15), [PR #28](https://github.com/0tak2/hanbis/pull/28).
