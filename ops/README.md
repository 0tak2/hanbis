# 운영자 PC의 식단 인식 도구

서버의 Compose·이미지 게시·백업·Bastion 접속은 [운영 배포 절차](deploy.md)를 참고하세요.

식단표 이미지는 서버에 업로드하지 않습니다. 이 도구는 운영자 PC에서 PaddleOCR 한국어 CPU 모델을 실행하고 메뉴 후보를 JSON으로 출력합니다. 날짜·제목·가격·안내문이 후보에 섞일 수 있으므로 운영자가 최종 메뉴를 정제합니다. 네트워크 스크래핑이나 서버 등록은 수행하지 않습니다.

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

운영자가 제목 등 불필요한 항목과 오인식을 제거하고 확정한 날짜, 매장 ID, 원본 URL을 더해 아래 요청을 만듭니다. 자동 날짜 추론이나 메뉴 의미 분류는 하지 않습니다.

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

## 테스트

```sh
python3 -m unittest discover -s ops/tests
```

테스트는 표준 라이브러리와 가짜 추론 결과만 사용하므로 모델 다운로드가 필요 없습니다.
