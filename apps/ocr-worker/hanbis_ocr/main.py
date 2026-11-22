import io
import logging
from contextlib import asynccontextmanager
from threading import Lock

import numpy as np
from fastapi import FastAPI, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

MODEL = "PP-OCRv5_mobile_det+korean_PP-OCRv5_mobile_rec/paddleocr-3.3.2"
MAX_BYTES = 20 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 30_000_000
logger = logging.getLogger(__name__)
inference_lock = Lock()


def load_engine():
    from paddleocr import PaddleOCR

    return PaddleOCR(
        text_detection_model_name="PP-OCRv5_mobile_det",
        text_recognition_model_name="korean_PP-OCRv5_mobile_rec",
        device="cpu",
        enable_mkldnn=False,
        cpu_threads=2,
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.engine = await run_in_threadpool(load_engine)
    yield


app = FastAPI(title="hanbis OCR", lifespan=lifespan)


class OcrLine(BaseModel):
    text: str
    confidence: float
    polygon: list[list[float]]


class OcrResult(BaseModel):
    text: str
    lines: list[OcrLine]
    model: str


def recognize(engine, data: bytes) -> OcrResult:
    try:
        with Image.open(io.BytesIO(data)) as image:
            # Paddle's NumPy input follows OpenCV's BGR convention.
            pixels = np.asarray(image.convert("RGB"))[:, :, ::-1].copy()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "유효한 이미지가 아닙니다.") from exc

    lines = []
    with inference_lock:
        for result in engine.predict(pixels):
            texts = result.get("rec_texts", [])
            scores = result.get("rec_scores", [])
            polygons = result.get("rec_polys", [])
            for text, score, polygon in zip(texts, scores, polygons, strict=True):
                lines.append(OcrLine(text=text, confidence=float(score), polygon=np.asarray(polygon).tolist()))
    return OcrResult(text="\n".join(line.text for line in lines), lines=lines, model=MODEL)


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL}


@app.post("/ocr", response_model=OcrResult)
async def ocr(image: UploadFile):
    data = await image.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "이미지는 20 MiB 이하여야 합니다.")
    if not data:
        raise HTTPException(422, "빈 이미지입니다.")
    try:
        return await run_in_threadpool(recognize, app.state.engine, data)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("OCR inference failed")
        raise HTTPException(500, "OCR 처리에 실패했습니다.") from exc
