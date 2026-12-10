# 식단 수집·검수·등록

서버의 Compose·이미지 게시·백업·Bastion 접속은 [운영 배포 절차](deploy.md)를 참고하세요.

매장별 원본 주소와 수집 방법은 [매장별 식단 수집 방법](menu-sources.md)에서 관리합니다. Codex는 `$hanbi-menu`, Claude Code는 `/hanbi-menu`로 공용 스킬을 호출합니다. 오전 9시 실행을 기준으로 하되 원본의 식단 날짜를 확인하고, 사용자가 요청한 과거 날짜도 그대로 등록합니다. 실행 예약은 별도 요청이 있을 때만 설정합니다.

공용 스킬 원본은 [SKILL.md](skills/hanbi-menu/SKILL.md)입니다. `.codex/skills/hanbi-menu`, `.agents/skills/hanbi-menu`, `.claude/skills/hanbi-menu`는 모두 이 원본 디렉터리를 가리키는 상대 심볼릭 링크입니다.

식단표 이미지는 서버에 업로드하지 않습니다. `parse_menu.py`는 운영자 PC에서 PaddleOCR 한국어 CPU 모델을 실행하고 메뉴 후보 JSON만 출력합니다. 네트워크 수집·서버 등록은 에이전트가 아래 절차로 수행합니다. 밥플러스·그린한식뷔페는 이미지 OCR, 오늘의밥상은 게시글 본문에서 메뉴를 추출합니다. 운영자 또는 요청받은 에이전트가 원본과 대조해 검수합니다.

## 설치

Python 3.11을 사용합니다. CPU용 PaddlePaddle 설치 패키지을 제공하는 macOS ARM64 또는 Linux x86_64 환경에서 실행하세요.

```sh
python3.11 -m venv ops/.venv
source ops/.venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r ops/requirements.txt
```

최초 실행 때 `PP-OCRv5_mobile_det`와 `korean_PP-OCRv5_mobile_rec` 모델을 다운로드하며 사용자 홈의 Paddle 모델 캐시를 사용합니다. CPU 추론을 사용하고 별도 서버나 API 키는 필요하지 않습니다. PaddlePaddle 설치 패키지 설치가 실패하면 [공식 설치 문서](https://www.paddlepaddle.org.cn/install/quick)를 확인하세요.

## 실행과 검토

```sh
python ops/parse_menu.py '/path/to/식단표.jpg' > /tmp/menu-candidates.json
```

stdout에는 UTF-8 JSON만 출력하고 다운로드·추론 로그와 오류는 stderr로 보냅니다. 지원하지 않는 이미지, 빈 파일, 20 MiB 초과, 추론 실패는 종료 코드 1입니다. 이미지는 메모리에서 읽으며 원본을 수정하지 않습니다.

```json
{ "items": ["오늘의 식단", "제육볶음", "김치찌개", "공기밥"] }
```

운영자 또는 에이전트가 제목 등 불필요한 항목과 오인식을 제거하고 확정한 날짜, 매장 ID, 개별 게시글 URL을 더해 아래 요청을 만듭니다. OCR 스크립트는 자동 날짜 추론이나 메뉴 의미 분류를 하지 않습니다. 오늘의밥상은 본문에서 추출한 메뉴를 같은 형식으로 작성합니다.

```json
{
  "items": ["제육볶음", "김치찌개", "공기밥"],
  "sourceUrl": "https://example.com/posts/menu",
  "publishedAt": null,
  "photoUrls": []
}
```

```sh
curl --fail-with-body -X PUT "$API_URL/api/admin/hanbis/1/menus?date=2026-11-29" \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -H 'Content-Type: application/json' \
  --data-binary @/tmp/menu.json
```

`/tmp/menu.json`은 검토한 최종 요청 본문입니다. 음식 실물 사진이 있으면 저장소 루트 README의 사전 서명 발급 → 직접 업로드 → CDN URL 등록 절차를 먼저 진행하세요. 식단표는 올리지 않습니다.

## 에이전트 등록 절차

1. 실행 시작 시 한국시간 기준 식단 날짜를 고정하고 매장 ID·이름을 조회합니다. 매장마다 날짜를 따로 지정할 수 있습니다. 당일 식단이 없으면 과거 식단을 오늘 날짜로 등록하지 않습니다.
2. Instagram은 수집 페이지 방문 전에 전용 세션의 직접 로그인 또는 지정한 로그인 ID로의 전환을 완료합니다. 자세한 계정·브라우저 규칙은 매장별 수집 문서를 따릅니다.
3. `data/menu-runs/<실행 구분>/<매장 ID>/<식단 날짜>/`에 원본·본문·OCR 후보·최종 JSON을 보관합니다. 이 디렉터리는 Git에서 제외됩니다. 불확실한 메뉴만 사용자에게 질문합니다.
4. 업로드 전에 기존 식단의 출처·메뉴·게시 시각과 사진 수·순서·바이트를 비교해 모두 같으면 등록을 건너뜁니다. 같은 사진은 기존 CDN URL을 재사용합니다. 새 음식 사진마다 `POST /api/admin/uploads/presign`에 실제 MIME과 바이트 수를 전송합니다. 응답의 `headers`를 적용해 `uploadUrl`로 PUT하고 CDN에서 내려받은 내용이 원본과 같은지 확인합니다. 서명 유효기간은 10분이며 별도 complete 호출은 없습니다. 서명 URL을 로그로 출력하지 않습니다.
5. 모든 사진 업로드가 성공하면 원본 순서의 CDN URL을 `photoUrls`에 넣습니다. 기존 날짜 식단을 GET으로 조회해 응답을 보관하고 동일하면 건너뜁니다. 다른 내용은 검수한 JSON으로 PUT하며 같은 날짜의 기존 메뉴·사진이 교체됩니다. 요청 결과가 불명확하면 GET으로 반영 여부를 먼저 확인합니다.
6. 공개 식단 API와 `/hanbis/<매장 ID>/menus/<식단 날짜>`에서 메뉴·날짜·출처·사진 순서를 확인합니다. 성공·건너뜀·실패를 매장별로 보고합니다. 음식 사진이 없는 게시글은 빈 `photoUrls`로 등록할 수 있습니다.

## 운영 VPS에서 API 호출

운영 서버는 `ssh vultr-hanbis`, 공개 주소는 `https://hanbis.0tag.dev`입니다. 관리자 키는 root 전용 `/etc/hanbis/hanbis.env`에서 원격으로 사용합니다. 키를 출력하거나 로컬로 복사하지 않고 `set -x`도 사용하지 않습니다. 인증 실패 때 키 값을 출력해 진단하지 않습니다.

다음 명령은 로컬에서 검수한 JSON만 SSH 표준 입력으로 전송합니다. 날짜·매장 ID는 실행 대상에 맞춥니다.

```sh
ssh vultr-hanbis 'set -eu; . /etc/hanbis/hanbis.env
curl --connect-timeout 10 --max-time 60 --fail-with-body -sS \
  -X PUT "https://hanbis.0tag.dev/api/admin/hanbis/1/menus?date=2026-12-11" \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -H "Content-Type: application/json" --data-binary @-' < /tmp/menu.json
```

매장 추가는 `POST /api/admin/hanbis`, 수정은 `PATCH /api/admin/hanbis/:id`를 사용합니다. 중복 이름·기존 ID를 먼저 확인하고 API가 발급한 ID를 검증합니다. 직접 SQL로 번호를 변경하지 않습니다. 등록만을 위해 앱을 재배포하지 않습니다.

운영 배포의 상세 이력은 `~/Git/wiki/Area/HANBIS/개발일지/2026-12-10.md`에 있습니다. 해당 이력과 키 파일에는 비밀값이 포함될 수 있으므로 내용을 통째로 출력하거나 PR에 복사하지 않습니다.

## 테스트

```sh
python3 -m unittest discover -s ops/tests
```

테스트는 표준 라이브러리와 가짜 추론 결과만 사용하므로 모델 다운로드가 필요 없습니다.
