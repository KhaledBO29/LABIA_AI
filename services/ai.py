from typing import Protocol

from schemas.analysis import AnalysisMode, AnalysisRequest, AnalysisResponse, Intensity, ReplyOption
from services.media import MediaInput


class AIService(Protocol):
    def analyze(
        self,
        request: AnalysisRequest,
        *,
        screenshot: MediaInput | None,
        audio: MediaInput | None,
    ) -> AnalysisResponse: ...


REPLIES: dict[AnalysisMode, dict[Intensity, tuple[str, str, str]]] = {
    AnalysisMode.LIGUE: {
        Intensity.TRANQUILO: (
            "Me gusta hablar contigo. ¿Cómo va tu día?",
            "Me dio curiosidad eso que contaste. ¿Me cuentas un poco más?",
            "Si te apetece, seguimos hablando otro día también.",
        ),
        Intensity.NORMAL: (
            "Me caes bien. ¿Te gustaría tomar un café esta semana?",
            "Me gusta cómo fluye esto. ¿Seguimos la conversación en persona?",
            "Me quedé con ganas de hablar más contigo. ¿Te pasa igual?",
        ),
        Intensity.DIRECTO: (
            "Me gustas. ¿Te gustaría salir conmigo?",
            "Me interesa conocerte mejor. ¿Estás en la misma sintonía?",
            "Quiero invitarte a salir este viernes. ¿Te apetece?",
        ),
    },
    AnalysisMode.RECLAMO: {
        Intensity.TRANQUILO: (
            "Me quedé pensando en lo que pasó. ¿Lo hablamos con calma?",
            "Quisiera entender cómo lo viste tú antes de sacar conclusiones.",
            "Me ayudaría que acordáramos cómo manejarlo la próxima vez.",
        ),
        Intensity.NORMAL: (
            "Lo que pasó me molestó. Quiero hablarlo contigo.",
            "Me gustaría escuchar tu versión y contarte cómo me afectó.",
            "¿Podemos acordar un cambio concreto para que esto mejore?",
        ),
        Intensity.DIRECTO: (
            "Esto me molestó y necesito que lo hablemos.",
            "Necesito entender qué pasó y que escuches cómo me afectó.",
            "Quiero un acuerdo claro sobre lo que haremos si vuelve a pasar.",
        ),
    },
    AnalysisMode.LIMITE: {
        Intensity.TRANQUILO: (
            "Prefiero dejar este tema por hoy.",
            "Por ahora necesito un poco de espacio. Podemos hablar después.",
            "Para seguir hablando, me ayudaría que bajáramos el tono.",
        ),
        Intensity.NORMAL: (
            "No me siento a gusto hablando de esto. Cambiemos de tema.",
            "Necesito espacio. Te escribiré cuando pueda retomar la conversación.",
            "Puedo seguir hablando si mantenemos un tono respetuoso.",
        ),
        Intensity.DIRECTO: (
            "No quiero seguir hablando de este tema. Respeta mi decisión.",
            "Voy a cerrar la conversación por hoy. Te pido que me des espacio.",
            "Si seguimos en este tono, voy a terminar la conversación.",
        ),
    },
    AnalysisMode.HUMOR: {
        Intensity.TRANQUILO: (
            "Necesito un café para procesar este giro de la trama.",
            "Mi cerebro todavía está cargando. ¿Me pasas el resumen?",
            "Voy a necesitar la versión con subtítulos.",
        ),
        Intensity.NORMAL: (
            "Esto da para un episodio extra. ¿Cuándo sale la segunda parte?",
            "Mi teoría tiene dos agujeros y un presupuesto bajísimo. Cuéntame más.",
            "Propongo una pausa para café con derecho a réplica.",
        ),
        Intensity.DIRECTO: (
            "Tengo preguntas. La primera es quién escribió este guion.",
            "Dame la versión corta antes de que saque una pizarra.",
            "Pido pausa oficial para café. Después seguimos con el drama.",
        ),
    },
}

APPROACHES: dict[AnalysisMode, tuple[tuple[str, str], ...]] = {
    AnalysisMode.LIGUE: (
        ("Mostrar interés", "Abre la puerta a seguir conociéndose."),
        ("Tomar la iniciativa", "Hace avanzar la conversación con una pregunta."),
        ("Invitar a continuar", "Expresa interés y deja espacio para decidir."),
    ),
    AnalysisMode.RECLAMO: (
        ("Abrir el diálogo", "Expresa que el tema merece atención."),
        ("Escuchar ambas versiones", "Invita a aclarar lo ocurrido."),
        ("Proponer un acuerdo", "Enfoca la conversación en un cambio concreto."),
    ),
    AnalysisMode.LIMITE: (
        ("Marcar el límite", "Expresa qué tema prefieres dejar."),
        ("Pedir espacio", "Pone una pausa a la conversación."),
        ("Fijar condiciones", "Aclara en qué condiciones puedes seguir hablando."),
    ),
    AnalysisMode.HUMOR: (
        ("Broma situacional", "Juega con lo sorprendente del momento."),
        ("Autohumor", "Pide una aclaración con un toque ligero."),
        ("Remate ligero", "Ayuda a cambiar el ritmo de la conversación."),
    ),
}


class MockAIService:
    def analyze(
        self,
        request: AnalysisRequest,
        *,
        screenshot: MediaInput | None,
        audio: MediaInput | None,
    ) -> AnalysisResponse:
        replies = [
            ReplyOption(approach=approach, suggested_message=message, subtext=subtext)
            for (approach, subtext), message in zip(
                APPROACHES[request.mode], REPLIES[request.mode][request.intensity], strict=True
            )
        ]
        return AnalysisResponse(
            chat_transcription="[Simulación] Captura recibida." if screenshot else None,
            audio_context_summary="[Simulación] Nota de voz recibida." if audio else None,
            replies=replies,
        )
