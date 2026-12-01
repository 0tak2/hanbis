# 개발 검증 스크립트

- `check_architecture.py`: API·contracts의 레이어, 관계형 스키마와 import 규칙을 검사합니다. `pnpm lint`에서 실행합니다.
- `eslint-api-style.mjs`: API의 중괄호·본문 스타일을 검사하는 ESLint 규칙입니다.
- `tests/`: 운영 도구의 Python 테스트입니다. `pnpm test:python`으로 실행합니다.

운영자가 실행하는 식단 인식 도구와 Python 의존성은 [ops](../ops/README.md)에 있습니다.
