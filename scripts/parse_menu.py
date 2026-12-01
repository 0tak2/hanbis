#!/usr/bin/env python3
"""Extract local menu candidates. Only the operator decides the final menu."""

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import sys

MAX_BYTES = 20 * 1024 * 1024


@contextmanager
def inference_logs_to_stderr():
    """Capture Python and native model stdout without polluting the JSON stream."""
    sys.stdout.flush()
    saved = os.dup(1)
    try:
        os.dup2(2, 1)
        yield
    finally:
        sys.stdout.flush()
        os.dup2(saved, 1)
        os.close(saved)


def menu_candidates(results):
    items = []
    for result in results:
        for text in result.get("rec_texts", []):
            normalized = " ".join(str(text).split())
            if normalized:
                items.append(normalized)
    return {"items": items}


def recognize(path):
    import numpy as np
    from PIL import Image
    from paddleocr import PaddleOCR

    Image.MAX_IMAGE_PIXELS = 30_000_000
    with Image.open(path) as image:
        pixels = np.asarray(image.convert("RGB"))[:, :, ::-1].copy()
    engine = PaddleOCR(
        text_detection_model_name="PP-OCRv5_mobile_det",
        text_recognition_model_name="korean_PP-OCRv5_mobile_rec",
        device="cpu",
        enable_mkldnn=False,
        cpu_threads=2,
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
    )
    return menu_candidates(engine.predict(pixels))


def main(argv=None, recognize_image=None):
    parser = argparse.ArgumentParser(description="식단표 이미지를 메뉴 후보 JSON으로 변환합니다.")
    parser.add_argument("image", type=Path, help="운영자 PC의 이미지 경로")
    args = parser.parse_args(argv)
    try:
        if not args.image.is_file():
            raise ValueError("이미지 파일을 찾을 수 없습니다.")
        if not 0 < args.image.stat().st_size <= MAX_BYTES:
            raise ValueError("이미지는 0바이트 초과, 20 MiB 이하여야 합니다.")
        with inference_logs_to_stderr():
            result = (recognize_image or recognize)(args.image)
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(f"이미지 인식 실패: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
