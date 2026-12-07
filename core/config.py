from typing import Literal

from pydantic import HttpUrl, PositiveFloat, PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:5173"]
    cors_origin_regex: str | None = None
    database_url: str = "sqlite:///./vibereply.db"
    max_image_bytes: PositiveInt = 10 * 1024 * 1024
    max_audio_bytes: PositiveInt = 25 * 1024 * 1024
    ai_base_url: HttpUrl = HttpUrl("http://127.0.0.1:11434/v1")
    ai_api_key: SecretStr | None = None
    app_access_password: SecretStr | None = None
    app_session_secret: SecretStr | None = None
    ai_timeout_seconds: PositiveFloat = 120
    vision_backend: Literal["auto", "multimodal", "ocr"] = "auto"
    vision_base_url: HttpUrl | None = None
    vision_model: str = "qwen2.5vl:7b"
    tesseract_command: str = "tesseract"
    tesseract_language: str = "spa"
    tessdata_prefix: str | None = None
    ocr_timeout_seconds: PositiveFloat = 20
    whisper_model: str = "base"
    whisper_device: Literal["cpu", "cuda"] = "cpu"
    whisper_compute_type: str = "int8"
    reply_model: str = "qwen2.5:7b"
