from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
Speaker = Literal["Tú", "Ell@", "Sin atribuir"]
ChatTone = Literal["frialdad", "sarcasmo", "interés", "reclamo", "duda", "neutral"]


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    speaker: Speaker
    text: NonEmptyText


class VisionContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    messages: list[ChatMessage] = Field(max_length=80)
    tone: ChatTone | None

    def transcription(self) -> str | None:
        return "\n".join(f"{message.speaker}: {message.text}" for message in self.messages) or None
