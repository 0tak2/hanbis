# 트랜잭션과 외부 I/O

## 개요

- 서비스가 `DrizzleDbProvider.withTransaction(async () => { ... })`으로 트랜잭션 경계를 정한다. 레포지토리는 호출할 때마다 `provider.db`를 사용해 ALS(AsyncLocalStorage)의 현재 트랜잭션에 합류한다.
- `withTransaction()`은 콜백의 반환값을 반환하고, 콜백이 예외를 던지면 전체를 롤백한다. 중첩 호출은 기존 트랜잭션에 합류하며 내부 실패를 catch해도 최종 커밋은 거부한다. 콜백 안의 비동기 작업은 모두 await한다.
- 논리적 관계 ID의 존재 확인, 연관 데이터 변경·삭제의 정합성을 서비스에서 보장한다. 동시 변경 및 삭제가 가능한 경우 관계의 부모 행을 잠그고 해당 트랜잭션에서 검증·변경한다. SQL은 레포지토리에서 실행한다.
- R2 통신과 PNG 생성은 DB 트랜잭션 밖에서 수행한다. 인프라 어댑터는 DB 업무 로직을 가지지 않는다.
- 서버에는 스크래핑, OCR, 스케줄링, 런타임 파일 저장을 구현하지 않는다. 운영자가 확정한 식단 내용을 재추론하지 않는다. 파일은 R2에 업로드하고 식단 등록 요청에 CDN URL을 포함한다.

## 이유

여러 테이블을 변경하는 하나의 업무 작업은 함께 커밋되거나 롤백되어야 한다. ALS를 통해 모든 레포지토리가 같은 트랜잭션을 사용하도록 하면 호출할 때마다 트랜잭션 객체를 전달할 필요가 없고 서비스가 작업 단위를 결정할 수 있다. DB의 FK 제약을 사용하지 않으므로 애플리케이션이 동시 변경 상황에서도 참조 정합성을 유지할 책임이 있다.

네트워크와 이미지 처리의 실행 시간은 DB와 독립적이며 실패할 수 있다. 이를 트랜잭션에 포함하면 잠금과 커넥션의 점유 시간이 길어진다. 서버에서 스크래핑 및 OCR을 제거하면 외부 서비스의 접근 제한이나 자동화 계정 정지가 식단 조회 서버의 장애로 이어지는 것을 줄일 수 있다.

## Bad practice

- 레포지토리 각각이 자체 트랜잭션을 생성하고 서비스는 각 호출을 독립적으로 실행한다. 레포지토리가 초기화 시점의 `provider.db`를 필드에 저장하여 현재 트랜잭션을 무시한다.
- 부모 존재 확인과 자식 생성을 별도 트랜잭션에서 진행하거나 관계 데이터 정리를 DB cascade에 맡긴다.
- `withTransaction()` 안에서 await하지 않은 비동기 작업을 시작하거나 내부 실패를 catch한 뒤 커밋된다고 가정한다.
- DB 행을 잠근 상태로 R2 업로드와 이미지 렌더링을 수행한다. 서버 파일시스템에 원본 사진을 영속 저장하거나 식단 등록 시 별도 업로드 완료 확인 엔드포인트를 불필요하게 요구한다.

## Good practice

```ts
return this.drizzleDbProvider.withTransaction(async () => {
  const hanbi = await this.hanbiRepository.findById(hanbiId, true);
  if (!hanbi) {
    throw new NotFoundException();
  }
  const menu = await this.dailyMenuRepository.upsert(hanbiId, date, input);
  await this.dailyMenuItemRepository.replace(menu.id, input.items);
  return menu;
});
```

레포지토리에서는 각 메서드에서 `this.drizzleDbProvider.db`로 쿼리를 실행한다. [DrizzleDbProvider](../apps/api/src/database/drizzle-db.provider.ts)와 [MenuService](../apps/api/src/menus/menu.service.ts)의 구조를 참고한다. 식단의 삭제도 서비스가 조합한 트랜잭션에서 자식 데이터까지 처리한다.

이미지는 관리자에게 발급한 presigned URL로 운영자가 업로드하고 식단 등록 API에 CDN URL을 전달한다. OG 이미지 생성과 게시의 경우 잠금 밖에서 PNG 생성·업로드를 진행하고, DB에 게시할 때 데이터 변경 여부를 확인한다. 스크래핑·OCR은 `ops/`의 운영 도구에서 실행한다.

관련 검토 Codex 첫 릴리즈 작업 세션의 Drizzle/ALS, 참조 정합성, R2 및 수동 식단 등록 요청과 [PR #2](https://github.com/0tak2/hanbis/pull/2).
