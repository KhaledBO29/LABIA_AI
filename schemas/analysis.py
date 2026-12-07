from enum import StrEnum

from pydantic import BaseModel, Field, field_validator


class AnalysisMode(StrEnum):
    LIGUE = "ligue"
    RECLAMO = "reclamo"
    LIMITE = "limite"
    HUMOR = "humor"


class Intensity(StrEnum):
    TRANQUILO = "tranquilo"
    NORMAL = "normal"
    DIRECTO = "directo"


class AnalysisRequest(BaseModel):
    mode: AnalysisMode
    intensity: Intensity
    text: str | None = Field(default=None, max_length=4000)

    @field_validator("text")
    @classmethod
    def normalize_text(cls, text: str | None) -> str | None:
        return text.strip() or None if text is not None else None


class ReplyOption(BaseModel):
    approach: str
    suggested_message: str
    subtext: str


class AnalysisResponse(BaseModel):
    chat_transcription: str | None
    audio_context_summary: str | None
    replies: list[ReplyOption] = Field(min_length=3, max_length=4)
