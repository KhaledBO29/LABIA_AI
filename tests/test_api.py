import json
import sys
import wave
from io import BytesIO
from types import SimpleNamespace

import httpx2
import pytest
from pydantic import SecretStr
from fastapi.testclient import TestClient
from PIL import Image

from core.config import Settings
from main import create_app
from schemas.analysis import AnalysisResponse
from services.model_client import ChatCompletionsClient

HEALTH = "/api/v1/health"
ANALYZE = "/api/v1/analyze"
HISTORY = "/api/v1/history"
ANALYSIS_FIELDS = {"mode": "limite", "intensity": "directo"}
REPLIES = [
    {"approach": "Pausa", "suggested_message": "Voy a tomarme un rato.", "subtext": "Marca una pausa."},
    {"approach": "Límite", "suggested_message": "Hasta aquí por hoy.", "subtext": "Cierra el tema."},
    {"approach": "Acuerdo", "suggested_message": "Lo hablamos mañana.", "subtext": "Propone retomarlo."},
]


@pytest.fixture(autouse=True)
def models(monkeypatch):
    state = SimpleNamespace(
        calls=[], whisper=[], reply_content={"replies": REPLIES}, failure=None,
        chat={
            "messages": [
                {"speaker": "Ell@", "text": "¿Ahora sí puedes hablar?"},
                {"speaker": "Tú", "text": "Necesito espacio."},
            ],
            "tone": "duda",
        },
        segments=["Ayer me escribió.", "Quiero que me dé espacio.", "Me siento agobiada."],
    )

    def handle(request):
        body = json.loads(request.content)
        state.calls.append((request.url, body))
        assert request.url.path == "/v1/chat/completions"
        assert body["response_format"]["type"] == "json_schema"
        assert body["response_format"]["json_schema"]["strict"] is True
        assert body["response_format"]["json_schema"]["schema"]["type"] == "object"
        if state.failure == "timeout":
            raise httpx2.ReadTimeout("detalle privado", request=request)
        if state.failure == "unavailable":
            return httpx2.Response(503, json={"error": "detalle privado"})
        content = state.chat if body["model"] == "vision-test" else state.reply_content
        return httpx2.Response(
            200, json={"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(content)}}]}
        )

    def connect(base_url, **kwargs):
        return ChatCompletionsClient(base_url, transport=httpx2.MockTransport(handle), **kwargs)

    class WhisperStub:
        def __init__(self, model_name, **kwargs):
            state.whisper.append(("load", model_name, kwargs))

        def transcribe(self, stream, **kwargs):
            state.whisper.append(("transcribe", stream.read(4), kwargs))
            return (SimpleNamespace(text=segment) for segment in state.segments), None

    monkeypatch.setattr("main.ChatCompletionsClient", connect)
    monkeypatch.setitem(sys.modules, "faster_whisper", SimpleNamespace(WhisperModel=WhisperStub))
    return state


@pytest.fixture
def settings(tmp_path):
    return Settings(
        _env_file=None,
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        ai_base_url="http://replies.test/v1",
        vision_base_url="http://vision.test/v1",
        vision_backend="multimodal",
        vision_model="vision-test",
        reply_model="reply-test",
        whisper_model="base",
        whisper_device="cpu",
        whisper_compute_type="int8",
    )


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


def test_upload_both_files_and_save_analysis(client, uploads, models):
    response = client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": " Contexto "}, files=uploads)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["chat_transcription"] == "Ell@: ¿Ahora sí puedes hablar?\nTú: Necesito espacio."
    assert "Qué pasó antes: Ayer me escribió." in result["audio_context_summary"]
    assert "Objetivo: Quiero que me dé espacio." in result["audio_context_summary"]
    assert "Estado de ánimo: Me siento agobiada." in result["audio_context_summary"]
    assert len(result["replies"]) == 3
    assert response.headers["cache-control"] == "no-store"

    (vision_url, vision), (reply_url, reply) = models.calls
    assert vision_url.host == "vision.test"
    assert reply_url.host == "replies.test"
    assert vision["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
    assert "Modo (limite)" in reply["messages"][0]["content"]
    assert "Intensidad (directo)" in reply["messages"][0]["content"]
    prompt_data = json.loads(reply["messages"][1]["content"])
    assert prompt_data["texto_usuario"] == "Contexto"
    assert prompt_data["tono_detectado"] == "duda"
    assert prompt_data["chat"] == models.chat["messages"]
    assert prompt_data["audio"]["objetivo"] == "Quiero que me dé espacio."
    assert models.whisper[0] == ("load", "base", {"device": "cpu", "compute_type": "int8"})
    assert models.whisper[1][1] == b"RIFF"
    assert models.whisper[1][2]["language"] == "es"

    entry, = client.get(HISTORY).json()
    assert entry["text"] == "Contexto"
    assert entry["mode"] == ANALYSIS_FIELDS["mode"]
    assert entry["intensity"] == ANALYSIS_FIELDS["intensity"]
    assert entry["result"] == result


def test_multiple_screenshots_are_merged_in_order_without_duplicated_messages(client, uploads, models):
    files = [("screenshots", uploads["screenshot"]), ("screenshots", uploads["screenshot"])]
    response = client.post(ANALYZE, data=ANALYSIS_FIELDS, files=files)
    assert response.status_code == 200, response.text
    assert response.json()["chat_transcription"].count("Ell@:") == 1
    assert [body["model"] for _, body in models.calls] == ["vision-test", "vision-test", "reply-test"]


@pytest.mark.parametrize(
    "extra_fields",
    [
        {"relationship_intent": "otro"},
        {"reply_adjustment": "shorter"},
    ],
)
def test_invalid_context_adjustment_is_returned_as_422(client, extra_fields):
    response = client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": "Contexto", **extra_fields})
    assert response.status_code == 422


def test_protected_analysis_and_history_need_access_token(settings):
    from fastapi.testclient import TestClient

    protected_settings = settings.model_copy(update={
        "app_access_password": SecretStr("test-password"),
        "app_session_secret": SecretStr("test-session-secret"),
    })
    with TestClient(create_app(protected_settings)) as protected_client:
        response = protected_client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": "Tema publico"})
        assert response.status_code == 401
        assert protected_client.get(HISTORY).status_code == 401
        login = protected_client.post("/api/v1/auth/login", json={"password": "test-password"})
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        response = protected_client.post(
            ANALYZE,
            data={**ANALYSIS_FIELDS, "ephemeral": "true", "text": "Tema publico"},
            headers=headers,
        )
        assert response.status_code == 200
        assert protected_client.get(HISTORY, headers=headers).json() == []


def test_ephemeral_analysis_preserves_existing_history(client, uploads, models):
    saved = client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": "Consulta guardada"})
    assert saved.status_code == 200
    assert [body["model"] for _, body in models.calls] == ["reply-test"]
    assert models.whisper == []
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

    class RecordingAIService:
        def analyze(self, request, *, screenshot, audio):
            streams.extend([screenshot.stream, audio.stream])
            assert screenshot.stream.read() == uploads["screenshot"][1]
            assert audio.stream.read() == uploads["audio"][1]
            if fail:
                raise RuntimeError("Error simulado")
            return AnalysisResponse(chat_transcription=None, audio_context_summary=None, replies=REPLIES)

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


@pytest.mark.parametrize(
    ("failure", "status"),
    [("timeout", 504), ("unavailable", 503), ("malformed", 502), ("duplicate", 502)],
)
def test_model_failures_are_sanitized_and_do_not_save_history(client, models, failure, status):
    models.failure = failure
    if failure == "malformed":
        models.reply_content = {"detalle privado": "incorrecto"}
    if failure == "duplicate":
        models.reply_content = {"replies": [REPLIES[0]] * 3}

    response = client.post(ANALYZE, data={**ANALYSIS_FIELDS, "text": "Consulta"})
    assert response.status_code == status
    assert "detalle privado" not in response.text
    assert client.get(HISTORY).json() == []


def test_empty_media_context_does_not_call_the_reply_model(client, models, uploads):
    models.chat = {"messages": [], "tone": None}
    models.segments = ["  "]
    response = client.post(ANALYZE, data=ANALYSIS_FIELDS, files=uploads)
    assert response.status_code == 422
    assert [body["model"] for _, body in models.calls] == ["vision-test"]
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
