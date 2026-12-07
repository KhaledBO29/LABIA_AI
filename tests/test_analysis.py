from io import BytesIO

import pytest
from fastapi import UploadFile
from PIL import Image
from pydantic import ValidationError
from starlette.datastructures import Headers

from schemas.analysis import AnalysisMode, AnalysisRequest, AnalysisResponse, Intensity
from services.ai import MockAIService
from services.media import InvalidMedia, validate_upload


@pytest.mark.parametrize("mode", list(AnalysisMode))
def test_mock_offers_distinct_messages_at_each_intensity(mode):
    mock = MockAIService()
    messages_by_intensity = set()
    for intensity in Intensity:
        result = mock.analyze(
            AnalysisRequest(mode=mode, intensity=intensity, text="  Contexto  "),
            screenshot=None,
            audio=None,
        )
        assert result.chat_transcription is None
        assert result.audio_context_summary is None
        assert len({option.approach for option in result.replies}) == 3
        messages = tuple(option.suggested_message for option in result.replies)
        assert len(set(messages)) == 3
        assert all(option.subtext for option in result.replies)
        messages_by_intensity.add(messages)
    assert len(messages_by_intensity) == len(Intensity)


def test_analysis_request_normalizes_optional_text():
    assert AnalysisRequest(mode="ligue", intensity="normal", text="  hola  ").text == "hola"
    assert AnalysisRequest(mode="ligue", intensity="normal", text="  ").text is None


@pytest.mark.parametrize("count", [0, 2, 5])
def test_analysis_response_rejects_wrong_option_count(count):
    option = {"approach": "Escuchar", "suggested_message": "Te leo", "subtext": "Invita al diálogo"}
    with pytest.raises(ValidationError, match="replies"):
        AnalysisResponse(chat_transcription=None, audio_context_summary=None, replies=[option] * count)


@pytest.mark.parametrize(
    ("format_name", "extension", "mime"),
    [("PNG", "png", "image/png"), ("JPEG", "JPG", "image/jpeg"), ("WEBP", "webp", "image/webp")],
)
def test_validate_image_preserves_original_stream(format_name, extension, mime):
    with BytesIO() as stream:
        Image.new("RGB", (8, 8)).save(stream, format_name)
        data = stream.getvalue()
        upload = UploadFile(stream, filename=f"chat.{extension}", headers=Headers({"content-type": mime}))
        media = validate_upload(upload, image=True, max_bytes=1024)
        assert media.extension == f".{extension.lower()}"
        assert media.stream.read() == data


def test_validate_image_rejects_content_that_does_not_match_extension():
    with BytesIO() as stream:
        Image.new("RGB", (8, 8)).save(stream, "JPEG")
        upload = UploadFile(stream, filename="chat.png", headers=Headers({"content-type": "image/png"}))
        with pytest.raises(InvalidMedia, match="contenido"):
            validate_upload(upload, image=True, max_bytes=1024)
