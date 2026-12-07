from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile

from schemas.analysis import AnalysisMode, AnalysisRequest, AnalysisResponse, Intensity
from services.ai import AIService, NoUsableContext
from services.history import HistoryRepository
from services.media import InvalidMedia, MediaInput, MediaTooLarge, validate_upload
from services.model_client import ModelServiceError, ModelTimeout, ModelUnavailable

router = APIRouter(tags=["analysis"])


def get_ai_service(request: Request) -> AIService:
    return request.app.state.ai_service


def _load_media(upload: UploadFile | None, *, image: bool, max_bytes: int) -> MediaInput | None:
    if upload is None:
        return None
    field = "screenshot" if image else "audio"
    try:
        return validate_upload(upload, image=image, max_bytes=max_bytes)
    except MediaTooLarge as exc:
        raise HTTPException(413, f"{field}: {exc}") from exc
    except InvalidMedia as exc:
        raise HTTPException(415, f"{field}: {exc}") from exc


@router.post(
    "/analyze",
    responses={
        413: {"description": "Carga demasiado grande"},
        415: {"description": "Formato inválido"},
        422: {"description": "Datos inválidos o contexto insuficiente"},
        502: {"description": "Respuesta inválida de un modelo"},
        503: {"description": "Modelo no disponible"},
        504: {"description": "Tiempo de respuesta del modelo agotado"},
    },
)
def analyze(
    request: Request,
    response: Response,
    ai_service: Annotated[AIService, Depends(get_ai_service)],
    mode: Annotated[AnalysisMode, Form()],
    intensity: Annotated[Intensity, Form()],
    text: Annotated[str | None, Form(max_length=4000)] = None,
    ephemeral: Annotated[bool, Form()] = False,
    screenshot: Annotated[UploadFile | None, File()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
) -> AnalysisResponse:
    analysis = AnalysisRequest(mode=mode, intensity=intensity, text=text)
    if analysis.text is None and screenshot is None and audio is None:
        raise HTTPException(422, "Envía texto, una captura o una nota de voz.")

    settings = request.app.state.settings
    try:
        image_input = _load_media(screenshot, image=True, max_bytes=settings.max_image_bytes)
        audio_input = _load_media(audio, image=False, max_bytes=settings.max_audio_bytes)
        result = ai_service.analyze(analysis, screenshot=image_input, audio=audio_input)
    except NoUsableContext as exc:
        raise HTTPException(422, str(exc)) from exc
    except ModelTimeout as exc:
        raise HTTPException(504, str(exc)) from exc
    except ModelUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except ModelServiceError as exc:
        raise HTTPException(502, str(exc)) from exc
    finally:
        try:
            if audio is not None:
                audio.file.close()
        finally:
            if screenshot is not None:
                screenshot.file.close()

    if not ephemeral:
        with request.app.state.session_factory() as session:
            HistoryRepository(session).save(analysis, result)

    response.headers["Cache-Control"] = "no-store"
    return result
