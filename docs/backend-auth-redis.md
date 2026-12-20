# 인증과 Redis

## 개요

- 비밀번호는 NFC로 정규화한 값으로 검증 및 Argon2id 해시를 수행한다. 사용자 자격 증명은 `users` 테이블에 관리한다.
- 사용자 인증 정보의 변경을 나타내는 `securityStamp`를 사용한다. `emailVerifiedAt`은 이메일 소유권 확인 시각을 나타낸다. 필드 이름이 의미하는 상태와 실제 용도가 일치해야 한다.
- 인증 및 가입 규칙은 실행 환경에 따라 우회하지 않는다. 이메일 인증을 추가하기 전의 기능 단계에 해당 로직을 미리 넣지 않으며, 추가 이후에는 개발 환경도 같은 규칙을 사용한다.
- Redis 연결은 기존 lazy 연결 방식을 사용해 최초 요청에서 연결하고 연결이 준비될 때까지 기다린다. 인증 상태 저장과 갱신은 여러 서버 인스턴스에서 실행될 수 있으므로 Redis의 원자적 명령을 사용한다.
- 단일 Redis 명령으로 가능한 작업은 해당 명령을 사용한다. Lua는 비교 후 갱신·삭제 등 원자성이 필요한 로직에 사용하며 복잡도와 접근 키 수를 줄인다. Lua는 별도 `.lua` 파일에 저장하여 서버 초기화 시 읽어 둔다.
- Lua 파일에 용도, 호출하는 TypeScript 메서드, KEYS·ARGV를 한 줄로 명시하고 TypeScript 호출부에도 Lua 경로를 한 줄 주석으로 표시한다.
- 세션 키 등 신규 키가 충돌하면 성공 처리하지 않는다. 인증 코드 실패 횟수를 관리하고 TTL을 유지한다. 리프레시 토큰을 갱신할 때 JTI를 원자적으로 비교하고 교체한다.

## 이유

한글 등 유니코드 문자는 동일한 형태로 표시되어도 조합형(NFD)과 완성형(NFC)의 바이트 표현이 다를 수 있다. 입력을 일관되게 처리해야 가입과 로그인 간 검증 결과가 달라지지 않는다. 인증 상태의 스탬프를 DB에서 비교하고 Redis의 기존 인증 데이터가 TTL로 만료되도록 하면 중복 무효화 상태와 역인덱스를 줄일 수 있다.

Redis 스크립트를 별도 파일로 두면 구문 강조 및 정적 분석이 가능하고 호출부에서 찾아보기 쉽다. 원자적 상태 변경을 최소 단위로 처리하면 스크립트의 동작과 동시 요청에서의 정합성을 검토하기 쉽다.

## Bad practice

- 해시 생성에는 NFC를 적용하지만 비밀번호 검증에는 입력을 그대로 전달한다.
- `authVersion`을 인증 체계 버전처럼 사용하거나 인증 가드에서 `this.production && !user.emailVerifiedAt`으로 검증을 분기한다.
- 현재 DB의 `securityStamp` 검사와 별개로 Redis에 사용자별 세션·인증 코드·권한 역인덱스, 별도 무효화 스탬프를 중복 관리한다.
- TypeScript의 문자열 안에 긴 Lua 스크립트를 작성하거나 단일 `SET NX EX`로 가능한 기능을 Lua에서 다시 구현한다.
- 인증 코드 검증 실패 시 TTL을 새로 설정하거나, 토큰 식별자 갱신을 별개의 GET과 SET으로 처리한다.

## Good practice

- [AuthPasswordService](../apps/api/src/auth/auth-password.service.ts)의 `normalize()`를 해시와 검증 양쪽에 사용한다.
- 비밀번호 변경·재설정, 탈퇴, 복구로 인증 상태가 변경되면 DB의 `securityStamp`를 증가시키고 보호 API·토큰 갱신·계정 작업에서 현재 값과 대조한다. 기존 Redis 인증 데이터는 TTL에 따라 만료되도록 한다.
- [AuthRedisStore](../apps/api/src/auth/auth-redis.store.ts)에서 `SET NX PXAT`으로 신규 세션의 충돌을 감지하고, 인증 코드 실패 시 시도 횟수를 올리면서 `KEEPTTL`을 사용한다.
- [verify-challenge.lua](../apps/api/src/auth/lua/verify-challenge.lua), [rotate-session.lua](../apps/api/src/auth/lua/rotate-session.lua)처럼 단일 키를 대상으로 검증·갱신·소비하고 JTI가 다르면 해당 세션을 무효화한다. 파일은 빌드 결과에도 포함되도록 Nest의 assets 구성을 유지한다.

관련 리뷰 [PR #11 NFC](https://github.com/0tak2/hanbis/pull/11#discussion_r4903850814), [PR #13 시도 횟수](https://github.com/0tak2/hanbis/pull/13#discussion_r4986608371), [TTL 유지](https://github.com/0tak2/hanbis/pull/13#discussion_r4986608631), [PR #8 Lua 단순화](https://github.com/0tak2/hanbis/pull/8#issuecomment-7862575376), [PR #20 Lua 파일 분리](https://github.com/0tak2/hanbis/pull/20).
