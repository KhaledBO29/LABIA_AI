from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
Speaker = Literal["Tú", "Ell@", "Sin atribuir"]
ChatTone = Literal["frialdad", "sarcasmo", "interés", "reclamo", "duda", "neutral"]


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    speaker: Speaker
    text: NonEmptyText
    timestamp: str | None = Field(default=None, max_length=32)


class VisionContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    messages: list[ChatMessage] = Field(max_length=80)
    tone: ChatTone | None

    def transcription(self) -> str | None:
        return "\n".join(f"{message.speaker}: {message.text}" for message in self.messages) or None


class AudioContext(BaseModel):
    transcript: str
    prior_event: str | None = None
    goal: str | None = None
    mood: str | None = None

    def summary(self) -> str | None:
        if not self.transcript:
            return None
        parts = [
            f"{label}: {value[:500]}"
            for label, value in (
                ("Qué pasó antes", self.prior_event),
                ("Objetivo", self.goal),
                ("Estado de ánimo", self.mood),
            )
            if value
        ]
        return "\n".join(parts) or self.transcript[:500]
