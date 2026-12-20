# API 개발과 테스트

## 개요

- Nest 12 CLI의 기본 ESM 구성을 사용한다. 상대 경로 import에는 `.js`를 붙이고 경로 계산은 `import.meta.dirname`을 사용한다. 개발 실행은 생성자 타입 메타데이터를 보존하는 TypeScript 컴파일을 사용한다.
- 공식 CLI와 팀의 기존 설정을 유지한다. 메서드 사이에 빈 줄을 두고 여는 중괄호는 선언·제어문과 같은 줄, 본문과 닫는 중괄호는 별도 줄에 두는 1TBS 형식을 사용한다. Oxlint와 ESLint의 규칙을 적용한다.
- 자원별 서비스의 단위 테스트는 소스 옆 `*.spec.ts`에 둔다. 테스트 대역은 Vitest의 `vi`를 사용한다.
- 컨트롤러는 Testcontainers PostgreSQL을 사용하는 실제 HTTP 통합 테스트로 검증하고 `test/*.e2e-spec.ts`에 둔다. Redis를 사용하는 기능은 테스트 전용 Redis도 사용한다. 모든 테스트 케이스 이름은 한국어로 작성한다.
- 통합 테스트는 외부 DB를 초기화하지 않고 테스트 전용 컨테이너를 생성·종료한다.

## 이유

프레임워크 버전 기본값과 실행 방식을 유지하면 DI 메타데이터나 ESM 로딩 등 프레임워크 동작이 개발과 배포 환경에서 어긋날 여지가 줄어든다. 일관된 코드 형식과 한국어 테스트 이름은 메서드 경계와 검증하는 업무 조건을 읽기 쉽게 한다. 실제 DB를 사용하는 HTTP 테스트로 검증·인가·트랜잭션·쿼리 동작이 연결된 상태를 확인할 수 있다.

## Bad practice

```ts
import { MenuService } from './menu.service';
test('should reject', () => { expect(result).toBe(false); });
```

공식 CLI 기본 구성을 임의로 교체하거나 컨트롤러의 HTTP 동작을 메서드 직접 호출만으로 확인한다. 개발용 DB를 통합 테스트에 연결해 테이블을 초기화하거나 린트 실패를 해결하기 위해 기존 규칙을 끈다.

## Good practice

```ts
import { MenuService } from './menu.service.js';

test('존재하지 않는 매장의 식단 등록을 거부한다', async () => {
  await expect(menuService.put(1n, date, input)).rejects.toThrow(NotFoundException);
});
```

자원별 서비스의 단위 테스트에서 업무 규칙을 검증하고, HTTP e2e에서 정상 및 오류 응답을 Testcontainers로 검증한다. 테스트가 종료되면 테스트 전용 컨테이너도 정리한다. 저장소 루트에서 `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm build`로 검증한다.

관련 리뷰 [PR #2 메서드 간격](https://github.com/0tak2/hanbis/pull/2#discussion_r4755253964), [최종 1TBS 형식 반영](https://github.com/0tak2/hanbis/pull/2#discussion_r4755899302), [테스트 요구사항](https://github.com/0tak2/hanbis/pull/2#discussion_r4755363227), [Vitest 적용 결과](https://github.com/0tak2/hanbis/pull/2#discussion_r4755901598).
