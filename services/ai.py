from typing import Protocol

from schemas.analysis import AnalysisRequest, AnalysisResponse, ConversationPreferences
from services.audio import AudioContextService
from services.media import MediaInput
from services.replies import ReplyGeneratorService
from services.vision import VisionService


class AIService(Protocol):
    def analyze(
        self,
        request: AnalysisRequest,
        *,
        screenshot: MediaInput | list[MediaInput] | None,
        audio: MediaInput | None,
    ) -> AnalysisResponse: ...


class NoUsableContext(ValueError):
    pass


class PipelineAIService:
    def __init__(
        self, vision: VisionService, audio: AudioContextService, replies: ReplyGeneratorService
    ):
        self.vision = vision
        self.audio = audio
        self.replies = replies

    def analyze(
        self,
        request: AnalysisRequest,
        *,
        screenshot: MediaInput | list[MediaInput] | None,
        audio: MediaInput | None,
    ) -> AnalysisResponse:
        chat = self.vision.analyze(screenshot) if screenshot is not None else None
        audio_context = self.audio.analyze(audio) if audio is not None else None
        chat_transcription = chat.transcription() if chat is not None else None
        if not (request.text or chat_transcription or (audio_context and audio_context.transcript)):
            raise NoUsableContext("La captura y el audio no contienen contexto legible.")

        replies, conversation_analysis = self.replies.generate_contextual(
            request, chat=chat, audio=audio_context
        )
        return AnalysisResponse(
            chat_transcription=chat_transcription,
            audio_context_summary=audio_context.summary() if audio_context else None,
            replies=replies,
            analysis=conversation_analysis,
            preferences=ConversationPreferences(
                relationship_intent=request.relationship_intent,
                custom_intent=request.custom_intent,
                preferred_tone=request.preferred_tone,
                intensity=request.intensity,
                relationship_stage=request.relationship_stage,
                age_status=request.age_status,
            ),
            warnings=conversation_analysis.safety_flags,
            requires_clarification=conversation_analysis.clarification_required,
        )
