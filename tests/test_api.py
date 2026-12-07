import wave
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from core.config import Settings
from main import create_app
from services.ai import MockAIService

HEALTH = "/api/v1/health"
ANALYZE = "/api/v1/analyze"
HISTORY = "/api/v1/history"
ANALYSIS_FIELDS = {"mode": "limite", "intensity": "directo"}


@pytest.fixture
def settings(tmp_path):
    return Settings(database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}")


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as test_client:
        yield test_client


@pytest.fixture
def uploads():
    with BytesIO() as picture:
        Image.new("RGB", (8, 8)).save(picture, "PNG")
        screenshot = picture.getvalue()

    with BytesIO() as sound:
        with wave.open(sound, "wb") as wav:
            wav.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
            # Supera el umbral de carga en memoria del parser.
            wav.writeframes(b"\x00" * (1024 * 1024 + 2))
        audio = sound.getvalue()

    return {
        "screenshot": ("chat.png", screenshot, "image/png"),
        "audio": ("contexto.wav", audio, "audio/wav"),
    }


def test_health_and_cors(client, settings):
    assert client.get(HEALTH).json() == {"status": "ok"}
    origin = settings.cors_origins[0]
    response = client.options(
        ANALYZE, headers={"Origin": origin, "Access-Control-Request-Method": "POST"}
    )
    assert response.status_code == 200
    assert response.headers["Access-Control-Allow-Origin"] == origin


def test_upload_both_files_and_save_analysis(client, uploads):
    response = client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": " Contexto "}, files=uploads)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["chat_transcription"].startswith("[Simulación]")
    assert result["audio_context_summary"].startswith("[Simulación]")
    assert len(result["replies"]) == 3
    assert response.headers["cache-control"] == "no-store"

    entry, = client.get(HISTORY).json()
    assert entry["text"] == "Contexto"
    assert entry["mode"] == ANALYSIS_FIELDS["mode"]
    assert entry["intensity"] == ANALYSIS_FIELDS["intensity"]
    assert entry["result"] == result


def test_ephemeral_analysis_preserves_existing_history(client, uploads):
    saved = client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": "Consulta guardada"})
    assert saved.status_code == 200
    before = client.get(HISTORY).json()
    assert len(before) == 1

    private = client.post(
        ANALYZE,
        data={**ANALYSIS_FIELDS, "ephemeral": "true", "text": "Información privada"},
        files=uploads,
    )
    assert private.status_code == 200
    assert len(private.json()["replies"]) == 3
    assert client.get(HISTORY).json() == before


@pytest.mark.parametrize(
    ("field", "filename", "mime", "expected_status"),
    [
        ("screenshot", "chat.gif", "image/gif", 415),
        ("screenshot", "chat.png", "image/png", 415),
        ("audio", "voz.flac", "audio/flac", 415),
        ("audio", "voz.wav", "audio/wav", 415),
    ],
)
def test_invalid_upload_does_not_create_history(client, field, filename, mime, expected_status):
    response = client.post(
        ANALYZE, data=ANALYSIS_FIELDS, files={field: (filename, b"invalid data", mime)}
    )
    assert response.status_code == expected_status
    assert response.json()["detail"].startswith(f"{field}:")
    assert client.get(HISTORY).json() == []


def test_mismatched_mime_type(client, uploads):
    name, content, _ = uploads["screenshot"]
    response = client.post(
        ANALYZE, data=ANALYSIS_FIELDS, files={"screenshot": (name, content, "image/jpeg")}
    )
    assert response.status_code == 415
    assert "MIME" in response.json()["detail"]


def test_rejects_over_limit_file_and_request(settings, uploads):
    settings.max_image_bytes = 16
    settings.max_audio_bytes = 32
    with TestClient(create_app(settings)) as client:
        image = client.post(ANALYZE, data=ANALYSIS_FIELDS, files={"screenshot": uploads["screenshot"]})
        assert image.status_code == 413
        assert image.json()["detail"].startswith("screenshot:")
        assert client.post(ANALYZE, data=ANALYSIS_FIELDS, files=uploads).status_code == 413
        assert client.get(HISTORY).json() == []


@pytest.mark.parametrize("fail", [False, True])
def test_upload_streams_close_after_processing(settings, uploads, fail):
    streams = []

    class RecordingAIService(MockAIService):
        def analyze(self, request, *, screenshot, audio):
            streams.extend([screenshot.stream, audio.stream])
            assert screenshot.stream.read() == uploads["screenshot"][1]
            assert audio.stream.read() == uploads["audio"][1]
            if fail:
                raise RuntimeError("Error simulado")
            return super().analyze(request, screenshot=screenshot, audio=audio)

    app = create_app(settings, ai_service=RecordingAIService())
    with TestClient(app, raise_server_exceptions=False) as client:
        result = client.post(ANALYZE, data=ANALYSIS_FIELDS, files=uploads)
        assert result.status_code == (500 if fail else 200)
        assert len(streams) == 2
        assert all(stream.closed for stream in streams)
        assert len(client.get(HISTORY).json()) == (0 if fail else 1)


@pytest.mark.parametrize(
    "fields",
    [ANALYSIS_FIELDS, {**ANALYSIS_FIELDS, "text": "   "}, {**ANALYSIS_FIELDS, "mode": "otro"}],
)
def test_requires_valid_mode_and_context(client, fields):
    assert client.post(ANALYZE, data=fields).status_code == 422
    assert client.get(HISTORY).json() == []


def test_history_survives_restart_and_supports_pagination_and_deletion(settings):
    with TestClient(create_app(settings)) as client:
        for text in ("Primera", "Segunda"):
            assert client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": text}).status_code == 200

    with TestClient(create_app(settings)) as client:
        response = client.get(HISTORY)
        recent, older = response.json()
        assert [recent["text"], older["text"]] == ["Segunda", "Primera"]
        assert response.headers["cache-control"] == "no-store"
        assert client.get(HISTORY, params={"limit": 1, "offset": 1}).json() == [older]
        entry_url = f"{HISTORY}/{recent['id']}"
        deleted = client.delete(entry_url)
        assert deleted.status_code == 204
        assert deleted.content == b""
        assert client.delete(entry_url).status_code == 404
        assert client.get(HISTORY).json() == [older]
