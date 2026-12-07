from io import BytesIO

import pytest
from fastapi import UploadFile
from PIL import Image
from pydantic import ValidationError
from starlette.datastructures import Headers

from schemas.analysis import AnalysisRequest, AnalysisResponse, ReplyOption
from services.media import InvalidMedia, validate_upload
from services.model_client import InvalidModelOutput
from services.safety import ResponseSafetyValidator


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


def test_response_safety_blocks_sexual_suggestions_until_adult_age_is_confirmed():
    request = AnalysisRequest(mode="ligue", intensity="atrevido")
    replies = [
        ReplyOption(approach=f"Opcion {i}", suggested_message="Hablemos de sexo.", subtext="Explicacion")
        for i in range(3)
    ]
    with pytest.raises(InvalidModelOutput):
        ResponseSafetyValidator().validate(request, replies)
    adult_request = AnalysisRequest(mode="ligue", intensity="atrevido", age_status="ambos_adultos")
    ResponseSafetyValidator().validate(adult_request, replies)
