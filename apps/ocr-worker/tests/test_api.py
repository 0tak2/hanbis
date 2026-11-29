import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from hanbis_ocr import main


class FakeEngine:
    def predict(self, _pixels):
        return [{"rec_texts": ["오늘의 식단", "제육볶음"], "rec_scores": [0.99, 0.95],
                 "rec_polys": np.array([[[0, 0], [10, 0], [10, 5], [0, 5]],
                                        [[0, 6], [10, 6], [10, 9], [0, 9]]])}]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "load_engine", lambda: FakeEngine())
    with TestClient(main.app) as client:
        yield client


def png():
    data = io.BytesIO()
    Image.new("RGB", (32, 32), "white").save(data, format="PNG")
    return data.getvalue()


def test_korean_text_with_line_metadata(client):
    response = client.post("/ocr", files={"image": ("menu.png", png(), "image/png")})
    assert response.status_code == 200
    result = response.json()
    assert result["text"] == "오늘의 식단\n제육볶음"
    assert result["lines"][1]["confidence"] == 0.95
    assert len(result["lines"][0]["polygon"]) == 4
    assert "korean" in result["model"]


def test_invalid_image_and_empty_upload(client):
    for data in (b"", b"not an image"):
        assert client.post("/ocr", files={"image": ("menu.png", data)}).status_code == 422


def test_empty_recognition_is_a_success(client, monkeypatch):
    monkeypatch.setattr(FakeEngine, "predict", lambda *_: [])
    response = client.post("/ocr", files={"image": ("menu.png", png())})
    assert response.status_code == 200
    assert response.json()["text"] == ""


def test_inference_failure_does_not_expose_engine_errors(client, monkeypatch):
    def fail(*_):
        raise RuntimeError("private engine detail")
    monkeypatch.setattr(FakeEngine, "predict", fail)
    response = client.post("/ocr", files={"image": ("menu.png", png())})
    assert response.status_code == 500
    assert "private engine detail" not in response.text
    assert client.get("/health").status_code == 200
