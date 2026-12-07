from typing import Annotated
from collections import defaultdict, deque
from threading import BoundedSemaphore, Lock
import time

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import ValidationError

from schemas.analysis import (
    AgeStatus, AnalysisMode, AnalysisRequest, AnalysisResponse, Intensity,
    PreferredTone, RelationshipIntent, RelationshipStage, ReplyAdjustment,
)
from services.ai import AIService, NoUsableContext
from services.history import HistoryRepository
from services.media import InvalidMedia, MediaInput, MediaTooLarge, validate_upload
from services.model_client import ModelServiceError, ModelTimeout, ModelUnavailable

router = APIRouter(tags=["analysis"])
_request_times: dict[str, deque[float]] = defaultdict(deque)
_request_times_lock = Lock()
_analysis_slot = BoundedSemaphore(1)
_RATE_WINDOW_SECONDS = 60 * 60
_RATE_LIMIT = 10


def _check_public_rate_limit(request: Request) -> None:
    client_ip = request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )
    now = time.monotonic()
    with _request_times_lock:
        if len(_request_times) > 5000:
            for known_ip, known_attempts in list(_request_times.items()):
                while known_attempts and now - known_attempts[0] > _RATE_WINDOW_SECONDS:
                    known_attempts.popleft()
                if not known_attempts:
                    _request_times.pop(known_ip, None)
        attempts = _request_times[client_ip]
        while attempts and now - attempts[0] > _RATE_WINDOW_SECONDS:
            attempts.popleft()
        if len(attempts) >= _RATE_LIMIT:
            raise HTTPException(429, "Límite de uso alcanzado. Prueba de nuevo más tarde.")
        attempts.append(now)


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


def _close_uploads(image_uploads: list[UploadFile], audio: UploadFile | None) -> None:
    if audio is not None:
        audio.file.close()
    for upload in image_uploads:
        upload.file.close()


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
    relationship_intent: Annotated[RelationshipIntent, Form()] = RelationshipIntent.NO_SE,
    custom_intent: Annotated[str | None, Form(max_length=200)] = None,
    preferred_tone: Annotated[PreferredTone, Form()] = "automatico",
    relationship_stage: Annotated[RelationshipStage, Form()] = "desconocida",
    age_status: Annotated[AgeStatus, Form()] = "desconocida",
    reply_adjustment: Annotated[ReplyAdjustment | None, Form()] = None,
    target_reply: Annotated[str | None, Form(max_length=600)] = None,
    screenshot: Annotated[UploadFile | None, File()] = None,
    screenshots: Annotated[list[UploadFile] | None, File()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
) -> AnalysisResponse:
    try:
        analysis = AnalysisRequest(
            mode=mode,
            intensity=intensity,
            text=text,
            relationship_intent=relationship_intent,
            custom_intent=custom_intent,
            preferred_tone=preferred_tone,
            relationship_stage=relationship_stage,
            age_status=age_status,
            reply_adjustment=reply_adjustment,
            target_reply=target_reply,
        )
    except ValidationError as exc:
        _close_uploads(([screenshot] if screenshot is not None else []) + (screenshots or []), audio)
        raise HTTPException(422, "Completa el objetivo personalizado o selecciona una respuesta para ajustar.") from exc
    image_uploads = ([screenshot] if screenshot is not None else []) + (screenshots or [])
    if analysis.text is None and not image_uploads and audio is None:
        raise HTTPException(422, "Envía texto, una captura o una nota de voz.")
    if len(image_uploads) > 5:
        _close_uploads(image_uploads, audio)
        raise HTTPException(413, "Adjunta un máximo de cinco capturas por consulta.")

    authenticated = request.scope.get("state", {}).get("authenticated", True)
    protected_instance = request.app.state.settings.app_access_password is not None
    if not authenticated or protected_instance:
        try:
            _check_public_rate_limit(request)
        except HTTPException:
            _close_uploads(image_uploads, audio)
            raise
    if not _analysis_slot.acquire(blocking=False):
        _close_uploads(image_uploads, audio)
        raise HTTPException(503, "Labia AI está atendiendo otra consulta. Intenta en un momento.")

    settings = request.app.state.settings
    try:
        image_inputs = [
            media for upload in image_uploads
            if (media := _load_media(upload, image=True, max_bytes=settings.max_image_bytes)) is not None
        ]
        audio_input = _load_media(audio, image=False, max_bytes=settings.max_audio_bytes)
        image_context = image_inputs[0] if len(image_inputs) == 1 else image_inputs or None
        result = ai_service.analyze(analysis, screenshot=image_context, audio=audio_input)
    except NoUsableContext as exc:
        raise HTTPException(422, str(exc)) from exc
    except ModelTimeout as exc:
        raise HTTPException(504, str(exc)) from exc
    except ModelUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except ModelServiceError as exc:
        raise HTTPException(502, str(exc)) from exc
    finally:
        _analysis_slot.release()
        _close_uploads(image_uploads, audio)

    if not ephemeral and request.scope.get("state", {}).get("authenticated", False):
        with request.app.state.session_factory() as session:
            HistoryRepository(session).save(analysis, result)

    response.headers["Cache-Control"] = "no-store"
    return result
