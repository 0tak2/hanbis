# 백엔드 계층과 모듈 구성

## 개요

- Controller → Service → Repository 3티어 구조를 지킨다. 컨트롤러는 HTTP 처리, 입력 검증 및 요청의 인증·인가를 담당한다.
- 업무 규칙, 참조 정합성, 여러 레포지토리의 조합과 트랜잭션 경계는 서비스가 담당한다. 두꺼운 서비스를 허용한다. 레포지토리는 데이터 접근에 집중한다.
- 자원별 하위 디렉터리와 Nest 서브모듈을 만든다. 관리자 전용 엔드포인트는 각 자원 모듈의 `*-admin.controller.ts`에 둔다. 관리자·일반 사용자 인증 가드와 인증 제공자는 `src/auth`의 `AuthModule`에서 관리하고 `AppModule`에 등록한다.
- 서비스가 다른 서비스를 직접 호출하는 경우를 줄인다. 보조 코드가 서비스로 오해될 수 있으면 구체적인 역할이 드러나는 이름을 쓰고 `Service` 접미사를 사용하지 않는다. 상태나 주입할 의존성이 없는 로직은 무상태 최상위 함수로 둔다.
- 클래스 의존성은 `@Injectable()`과 생성자 타입 메타데이터로 자동 주입한다. `@Inject()`는 별도 토큰이 필요한 경우에만 사용한다.
- 환경 설정은 Zod 검증을 거친 Nest `ConfigService`로 주입한다.

## 이유

자원별로 API와 데이터 변경 흐름을 찾을 수 있어야 권한 정책과 의존성을 읽기 쉽다. 업무 규칙을 서비스에 모으면 레포지토리의 데이터 접근 책임과 트랜잭션 경계가 명확해진다. 필요한 상태와 의존성이 있는 객체만 주입하면 서비스 그래프와 테스트 대역을 단순하게 유지할 수 있다. 시작 시 검증한 설정을 주입하면 모듈을 불러오는 순서에 따른 설정 차이를 방지할 수 있다.

## Bad practice

- `AdminModule`과 `AdminController` 한 곳에 매장, 식단, 업로드 엔드포인트를 모두 넣고 이를 위해 각 서비스가 서로 호출한다.
- 컨트롤러에서 Drizzle 쿼리를 실행하거나 레포지토리에서 다른 레포지토리를 호출하며 업무 로직을 수행한다.
- `@Inject(MenuService)`를 클래스 타입 주입에도 반복하고, 데이터 변환 함수 하나를 위해 `MenuSerializerService`를 DI에 등록한다.
- 모듈 import 시 `export const settings = { databaseUrl: process.env.DATABASE_URL }` 같은 전역 객체를 생성한다.

## Good practice

```text
src/
  auth/auth.module.ts
  hanbis/hanbi.module.ts
  hanbis/hanbi-admin.controller.ts
  menus/menu.module.ts
  menus/menu-admin.controller.ts
  menus/menu.service.ts
  menus/daily-menu.repository.ts
```

```ts
@Injectable()
export class MenuService {
  constructor(private readonly dailyMenuRepository: DailyMenuRepository) {
  }
}
```

설정이 필요한 클래스에는 `ConfigService<Configuration, true>`를 주입하고 `configService.get('CDN_BASE_URL', { infer: true })`처럼 검증된 값을 사용한다. 의존성이 없는 직렬화 로직은 기존 `serializeMenu` 같은 함수로 두고, 서비스에서 필요한 레포지토리를 주입받아 업무 흐름을 구성한다.

관련 리뷰 [PR #2 자원별 모듈](https://github.com/0tak2/hanbis/pull/2#discussion_r4755319142), [관리자 컨트롤러](https://github.com/0tak2/hanbis/pull/2#discussion_r4755288735), [자동 주입](https://github.com/0tak2/hanbis/pull/2#discussion_r4755261113), [ConfigService](https://github.com/0tak2/hanbis/pull/2#discussion_r4755328366).
