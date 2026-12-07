from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import sessionmaker
from starlette.concurrency import run_in_threadpool

from api.analysis import router as analysis_router
from api.health import router as health_router
from api.history import router as history_router
from core.config import Settings
from core.database import create_database_engine
from models.history import Base
from services.ai import AIService, MockAIService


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
            yield
        finally:
            await run_in_threadpool(engine.dispose)

    app = FastAPI(title="VibeReply", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.ai_service = ai_service if ai_service is not None else MockAIService()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type"],
    )
    app.include_router(health_router, prefix="/api/v1")
    app.include_router(
        analysis_router,
        prefix="/api/v1",
        max_body_size=settings.max_image_bytes + settings.max_audio_bytes + 64 * 1024,
        form_limits={"max_files": 2, "max_fields": 4, "max_part_size": 16 * 1024},
    )
    app.include_router(history_router, prefix="/api/v1")
    return app


app = create_app()
