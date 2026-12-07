from pydantic import PositiveInt
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173"]
    database_url: str = "sqlite:///./vibereply.db"
    max_image_bytes: PositiveInt = 10 * 1024 * 1024
    max_audio_bytes: PositiveInt = 25 * 1024 * 1024
