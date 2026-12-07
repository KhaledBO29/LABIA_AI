from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class AnalysisMode(StrEnum):
    LIGUE = "ligue"
    RECLAMO = "reclamo"
    LIMITE = "limite"
    HUMOR = "humor"


class Intensity(StrEnum):
    TRANQUILO = "tranquilo"
    NORMAL = "normal"
    DIRECTO = "directo"
    CASUAL = "casual"
    SUTIL = "sutil"
    JUGUETON = "jugueton"
    COQUETO = "coqueto"
    ATREVIDO = "atrevido"


class RelationshipIntent(StrEnum):
    DIVERTIRSE = "divertirse"
    CONOCER = "conocer"
    SERIA = "seria"
    CITA = "cita"
    CASUAL_ADULTOS = "casual_adultos"
    AMISTAD_DERECHOS_ADULTOS = "amistad_derechos_adultos"
    AMISTAD = "amistad"
    RECUPERAR_CONEXION = "recuperar_conexion"
    RESOLVER_MALENTENDIDO = "resolver_malentendido"
    NO_SE = "no_se"
    OTRO = "otro"


PreferredTone = Literal[
    "automatico", "natural", "divertido", "coqueto", "romantico", "misterioso",
    "directo", "seguro", "atrevido", "casual", "empatico", "serio",
]
RelationshipStage = Literal["desconocida", "conociendose", "amistad", "saliendo", "relacion"]
AgeStatus = Literal["desconocida", "ambos_adultos"]
ReplyAdjustment = Literal["shorter", "natural", "funny", "tone", "regenerate"]


class AnalysisRequest(BaseModel):
    mode: AnalysisMode
    intensity: Intensity
    text: str | None = Field(default=None, max_length=4000)
    relationship_intent: RelationshipIntent = RelationshipIntent.NO_SE
    custom_intent: str | None = Field(default=None, max_length=200)
    preferred_tone: PreferredTone = "automatico"
    relationship_stage: RelationshipStage = "desconocida"
    age_status: AgeStatus = "desconocida"
    reply_adjustment: ReplyAdjustment | None = None
    target_reply: str | None = Field(default=None, max_length=600)

    @field_validator("text")
    @classmethod
    def normalize_text(cls, text: str | None) -> str | None:
        return (text or "").strip() or None

    @field_validator("custom_intent")
    @classmethod
    def normalize_custom_intent(cls, text: str | None) -> str | None:
        return (text or "").strip() or None

    @model_validator(mode="after")
    def validate_custom_intent_and_adjustment(self):
        if self.relationship_intent == RelationshipIntent.OTRO and not self.custom_intent:
            raise ValueError("Escribe el objetivo personalizado.")
        if self.reply_adjustment and not self.target_reply:
            raise ValueError("Selecciona una respuesta para ajustar.")
        return self


class ReplyOption(BaseModel):
    approach: str
    suggested_message: str
    subtext: str
    tone: str | None = None
    intensity: Intensity | None = None
    context_references: list[str] = Field(default_factory=list, max_length=4)


class ConversationAnalysis(BaseModel):
    summary: str = ""
    last_received_message: str | None = None
    current_topic: str | None = None
    observed_tone: str | None = None
    relevant_signals: list[str] = Field(default_factory=list, max_length=6)
    uncertainties: list[str] = Field(default_factory=list, max_length=5)
    missing_context: list[str] = Field(default_factory=list, max_length=5)
    clarification_required: bool = False
    clarification_questions: list[str] = Field(default_factory=list, max_length=3)
    safety_flags: list[str] = Field(default_factory=list, max_length=4)


class ConversationPreferences(BaseModel):
    relationship_intent: RelationshipIntent = RelationshipIntent.NO_SE
    custom_intent: str | None = None
    preferred_tone: PreferredTone = "automatico"
    intensity: Intensity
    relationship_stage: RelationshipStage = "desconocida"
    age_status: AgeStatus = "desconocida"


class AnalysisResponse(BaseModel):
    chat_transcription: str | None
    audio_context_summary: str | None
    replies: list[ReplyOption] = Field(min_length=3, max_length=4)
    analysis: ConversationAnalysis | None = None
    preferences: ConversationPreferences | None = None
    warnings: list[str] = Field(default_factory=list, max_length=4)
    requires_clarification: bool = False
