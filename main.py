from collections.abc import AsyncIterator
from contextlib import ExitStack, asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import sessionmaker
from starlette.concurrency import run_in_threadpool

from api.analysis import router as analysis_router
from api.auth import router as auth_router
from api.health import router as health_router
from api.history import router as history_router
from core.config import Settings
from core.database import create_database_engine
from models.history import Base
from services.ai import AIService, PipelineAIService
from services.audio import AudioContextService
from services.auth import verify_access_token
from services.model_client import ChatCompletionsClient
from services.replies import ReplyGeneratorService
from services.vision import build_vision_service


def create_app(
    settings: Settings | None = None, ai_service: AIService | None = None
) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        engine = create_database_engine(settings.database_url)
        try:
            await run_in_threadpool(Base.metadata.create_all, engine)
            app.state.session_factory = sessionmaker(bind=engine)
            with ExitStack() as resources:
                app.state.ai_service = (
                    ai_service if ai_service is not None else _build_ai_service(settings, resources)
                )
                yield
        finally:
            await run_in_threadpool(engine.dispose)

    app = FastAPI(title="Labia AI", version="1.0.0", lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(_AccessTokenMiddleware, settings=settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.include_router(auth_router, prefix="/api/v1/auth")
    app.include_router(health_router, prefix="/api/v1")
    app.include_router(
        analysis_router,
        prefix="/api/v1",
        max_body_size=settings.max_image_bytes * 5 + settings.max_audio_bytes + 64 * 1024,
        form_limits={"max_files": 6, "max_fields": 12, "max_part_size": 16 * 1024},
    )
    app.include_router(history_router, prefix="/api/v1")
    return app


class _AccessTokenMiddleware:
    def __init__(self, app, *, settings: Settings):
        self.app = app
        self.settings = settings

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        method = scope.get("method", "GET")
        if method == "OPTIONS" or path in {"/api/v1/health", "/api/v1/auth/login"}:
            await self.app(scope, receive, send)
            return

        password = self.settings.app_access_password
        session_secret = self.settings.app_session_secret
        if path == "/api/v1/analyze":
            authorized = password is None and session_secret is None
            if password is not None or session_secret is not None:
                headers = {key.lower(): value for key, value in scope.get("headers", [])}
                authorization = headers.get(b"authorization", b"").decode("latin1")
                scheme, _, token = authorization.partition(" ")
                authorized = (
                    scheme.lower() == "bearer"
                    and session_secret is not None
                    and verify_access_token(token, session_secret.get_secret_value())
                )
            if not authorized:
                response = JSONResponse({"detail": "Inicia sesión para usar Labia AI."}, status_code=401)
                await response(scope, receive, send)
                return
            scope.setdefault("state", {})["authenticated"] = authorized
            await self.app(scope, receive, send)
            return

        if password is not None or session_secret is not None:
            headers = {key.lower(): value for key, value in scope.get("headers", [])}
            authorization = headers.get(b"authorization", b"").decode("latin1")
            scheme, _, token = authorization.partition(" ")
            valid = (
                scheme.lower() == "bearer"
                and session_secret is not None
                and verify_access_token(token, session_secret.get_secret_value())
            )
            if not valid:
                response = JSONResponse({"detail": "Inicia sesión para usar Labia AI."}, status_code=401)
                await response(scope, receive, send)
                return

        await self.app(scope, receive, send)


def _build_ai_service(settings: Settings, resources: ExitStack) -> PipelineAIService:
    def connect(base_url: str) -> ChatCompletionsClient:
        client = ChatCompletionsClient(
            base_url, timeout=settings.ai_timeout_seconds, api_key=settings.ai_api_key
        )
        resources.callback(client.close)
        return client

    reply_client = connect(str(settings.ai_base_url))
    vision_client = reply_client
    if settings.vision_base_url is not None and settings.vision_backend != "ocr":
        vision_client = connect(str(settings.vision_base_url))

    return PipelineAIService(
        build_vision_service(settings, vision_client),
        AudioContextService(
            settings.whisper_model,
            device=settings.whisper_device,
            compute_type=settings.whisper_compute_type,
        ),
        ReplyGeneratorService(reply_client, settings.reply_model),
    )


app = create_app()
