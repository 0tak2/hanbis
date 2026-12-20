# 데이터 모델과 레포지토리

## 개요

- PostgreSQL/RDS는 관계형 데이터베이스로 사용한다. 반복 값과 독립된 관계는 별도 자식 테이블로 정규화한다. 배열·JSON 컬럼에 반복 데이터를 저장하지 않으며 API 배열은 정렬된 조회 결과로 조립한다.
- 모든 PK와 관계 ID는 PostgreSQL `bigint`를 사용한다. ID를 JSON으로 전달할 때는 10진수 문자열로 변환하며 UUID는 사용하지 않는다.
- DB 외래 키 제약은 금지한다. Drizzle `.references()`, `foreignKey()`, SQL `FOREIGN KEY`, DB cascade를 사용하지 않는다. 논리적 관계 ID와 인덱스, 유일성 제약은 사용한다. 참조 정합성은 서비스에서 트랜잭션으로 관리한다.
- **1테이블 1레포지토리** 원칙을 고수한다. 일반 레포지토리는 자신의 테이블만 접근한다. 다른 레포지토리를 호출하거나 업무 흐름을 소유하지 않는다. 여러 테이블의 조회 결과를 서비스에서 조합할 수 있으면 그렇게 한다.
- 두 개 이상 테이블의 데이터를 조인한 결과로 페이징·검색·정렬해야 하는 등 DB 수준의 조인이 불가피한 조회는 예외적으로 `*.join-repository.ts`에 둔다. 조인 레포지토리는 연관관계의 주인, 즉 논리적 FK 컬럼을 보유한 엔티티를 기준으로 이름과 위치, 조회의 기준을 정한다. 다대다 관계에서는 매핑 테이블이 그 주인이다.
- 조인 레포지토리도 조회만 담당한다. 업무 규칙과 트랜잭션 경계, 응답 조립은 서비스가 담당한다.

## 이유

관계형 데이터로 저장하면 개별 식단 항목 검색, 순서 관리, 유일성 검증, 변경 범위 추적이 가능하다. 레포지토리의 접근 테이블을 한정하면 어떤 테이블이 변경되는지 파악하기 쉽고 업무 규칙 중복을 줄일 수 있다.

조인 대상의 검색 조건이나 정렬 순서가 페이지에 포함될 행을 결정한다면 DB에서 검색·정렬·커서 조건을 적용한 결과를 제한해야 한다. 서비스에서 페이지를 미리 잘라 조합하면 조건에 맞는 행이 누락되거나 페이지 크기가 달라질 수 있다. 관계 ID를 가진 엔티티가 명시적 조회 기준이 되면 조인의 책임과 페이지의 단위도 분명해진다.

## Bad practice

- `daily_menus.items`나 `daily_menus.photoUrls`에 배열이나 JSON을 넣어 한 행으로 저장한다. `menu_og_images`의 캐시 정보를 원본 식단 행에 섞는다.
- `HanbiRepository`에서 `user_hanbi_likes`, `daily_menus`를 함께 읽어 사용자 즐겨찾기 목록 및 검색을 제공한다.
- 즐겨찾기 페이지를 먼저 `LIMIT 20`으로 조회한 뒤 매장명을 애플리케이션에서 검색하거나, 전체 매장과 즐겨찾기를 읽어 메모리에서 검색·정렬·페이징한다.
- 다대다 즐겨찾기 조회를 관계 ID를 갖지 않는 매장 엔티티에 귀속시키거나, 조인을 위해 기존 수정 레포지토리의 책임을 늘린다.

## Good practice

### 정규화 및 기본 레포지토리

- 식단은 `daily_menus`, 식단 항목과 사진은 `daily_menu_items`, `daily_menu_photos`에 저장한다. 자식 행에는 `menu_id`, `position`을 두고 `(menu_id, position)`으로 유일성과 순서를 관리한다.
- `user_hanbi_likes`에 `user_id`, `hanbi_id`를 두고 `(user_id, hanbi_id)` 유일 인덱스를 설정한다. `UserHanbiLikeRepository`는 이 매핑 테이블의 생성·삭제·ID 조회만 처리한다.
- 오늘의 식단에 사용자별 별표 상태만 추가하는 조회는 서비스에서 `TodayMenuJoinRepository`의 식단 목록과 `UserHanbiLikeRepository.listHanbiIds()`를 읽고 `Set`으로 조합한다.

### 조회 전용 조인 레포지토리

즐겨찾는 매장 목록은 `user_hanbi_likes`가 `user_id`와 `hanbi_id`를 가지므로 [UserHanbiLikesJoinRepository](../apps/api/src/users/user-hanbi-likes.join-repository.ts)에서 이 테이블을 조회 기준으로 사용한다. 매장은 내부 조인하고, 오늘 식단이 없는 매장도 반환할 수 있도록 식단은 왼쪽 조인한다.

```ts
list({ userId, date, limit, cursor }: {
  userId: bigint;
  date: string;
  limit: number;
  cursor?: bigint;
}) {
  return this.drizzleDbProvider.db
    .select({ id: userHanbiLikes.id, hanbi: hanbiProjection, menu: menuProjection })
    .from(userHanbiLikes)
    .innerJoin(hanbis, eq(hanbis.id, userHanbiLikes.hanbiId))
    .leftJoin(dailyMenus, and(eq(dailyMenus.hanbiId, hanbis.id), eq(dailyMenus.mealDate, date)))
    .where(and(eq(userHanbiLikes.userId, userId), cursor === undefined ? undefined : lt(userHanbiLikes.id, cursor)))
    .orderBy(desc(userHanbiLikes.id))
    .limit(limit);
}
```

스키마의 복합 인덱스 `(user_id, id)`에 맞게 사용자를 등호로 제한하고, `id < cursor`로 다음 페이지를 읽는다. 정렬 순서와 커서 조건을 일치시킨다. 매장명 검색을 추가하는 경우에도 같은 SQL의 `where`에 검색 조건을 적용한 뒤 `limit`을 적용한다. 1:N 조인으로 기준 행이 중복될 수 있다면 한 페이지의 단위와 결과 행 수가 일치하도록 조회를 구성한다.

서비스는 필요한 경우 `limit + 1`을 조회해 다음 페이지 존재 여부를 판정하고, 반환한 마지막 행의 ID를 다음 커서로 만들어 DTO에 담는다.

관련 리뷰 [PR #2 정규화](https://github.com/0tak2/hanbis/pull/2#discussion_r4755196581), [PR #24 복합 인덱스와 커서](https://github.com/0tak2/hanbis/pull/24#discussion_r4990664584), [조인 레포지토리와 연관관계 주인](https://github.com/0tak2/hanbis/pull/24#discussion_r4990675310).
