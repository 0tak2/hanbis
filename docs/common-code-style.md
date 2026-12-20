# 코드 가독성과 명명

## 개요

- 인자가 많아 호출부에서 각 값의 의미를 구분하기 어렵고 별도 도메인 타입으로 묶을 이유가 없으면 객체 하나를 받는다. 인자 타입은 함수 선언에 인라인으로 적는다.
- 의존성을 주입받는 변수는 클래스 이름에서 첫 글자를 소문자로 바꾼 이름을 사용한다. 예를 들어 `UsersRepository`는 `usersRepository`로 쓴다. 같은 타입을 여러 역할로 주입하는 경우에는 역할이 드러나는 이름을 사용한다.
- 도메인과 기술적 의미가 정확히 드러나는 이름을 사용한다. 실제 요구사항이 있는 코드부터 구현하고 가상의 미래 기능을 위한 타입·인터페이스·목 구현을 추가하지 않는다.
- 주석은 일반적으로 작성하지 않는다. 꼭 필요한 경우나 개발자가 요청한 경우 한국어로 한 줄 이내로 작성한다.

## 이유

위치 인자가 늘면 순서가 뒤바뀌어도 타입 검사로 알아내기 어려울 수 있다. 객체 리터럴에서 의미를 확인할 수 있도록 하고, 일회성 인자 타입을 찾기 위해 다른 선언을 탐색하는 비용을 줄인다. 의존성 이름에서 타입을 추적할 수 있어야 긴 메서드에서도 호출한 컴포넌트를 식별할 수 있다.

## Bad practice

```ts
constructor(private readonly users: UsersRepository) {
}

await this.createTokenPair(user, sessionId, refreshJti, expiresAt, now);
await this.applyRateLimit('login', email, ipAddress, 10, 900, 30, 900);
```

위치 인자로 전달되는 값의 역할과 `users`의 실제 타입을 호출부에서 추측해야 한다. 이 문제를 해결하기 위해 단일 메서드 전용 `TokenPairOptions` 인터페이스를 따로 정의하는 것도 피한다.

## Good practice

```ts
constructor(private readonly usersRepository: UsersRepository) {
}

const tokens = await this.createTokenPair({
  user,
  sessionId,
  refreshJti,
  refreshExpiresAt: expiresAt,
  now,
});

await this.applyRateLimit({
  name: 'login',
  email,
  ip: ipAddress,
  emailLimit: 10,
  emailTtlSeconds: 900,
  ipLimit: 30,
  ipTtlSeconds: 900,
});
```

[AuthService](../apps/api/src/auth/auth.service.ts)의 `createTokenPair`처럼 메서드 선언부에 `{ user, sessionId, refreshJti, refreshExpiresAt, now = Date.now() }: { user: UserRow; sessionId: string; refreshJti: string; refreshExpiresAt: number; now?: number }`로 인자 타입을 작성한다.

인자 자체로 의미가 명확한 `findById(id)` 같은 단순 호출은 그대로 사용한다. 여러 곳에서 재사용되는 `AuthSession` 같은 도메인 타입은 따로 정의할 수 있다.

인증 상태의 변경 여부를 나타내는 값에는 `securityStamp`처럼 역할이 분명한 이름을 사용한다. 구체적인 인증 지침은 [인증과 Redis](backend-auth-redis.md)를 참고한다.

관련 리뷰 [PR #11 의존성 이름](https://github.com/0tak2/hanbis/pull/11#issuecomment-7672539735), Codex 사용자 시스템 작업 세션의 객체 인자 및 명명 요청.
