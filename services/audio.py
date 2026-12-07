import re
from threading import Lock
from typing import BinaryIO, TYPE_CHECKING

from schemas.context import AudioContext
from services.media import MediaInput
from services.model_client import ModelUnavailable

if TYPE_CHECKING:
    from faster_whisper import WhisperModel

CLAUSE_BOUNDARY = re.compile(r"(?<=[.!?])\s+|[;\n]+|,\s*(?:pero\s+)?|\s+pero\s+", re.I)
EVENT = re.compile(
    r"\b(?:ayer|anoche|antes|hace (?:un|una|dos|tres|varios)|"
    r"me (?:dijo|escribió|llamó|respondió|contó|dejó|preguntó)|"
    r"discutimos|quedamos|pasó que|lo que pasó|habíamos)\b",
    re.I,
)
GOAL = re.compile(
    r"\b(?:(?:no )?quiero|quisiera|mi objetivo|mi idea|necesito|me gustaría|"
    r"busco|intento|mi intención)\b",
    re.I,
)
MOOD = re.compile(
    r"\b(?:me siento|me sentí|estoy (?:muy )?(?:molest[oa]|enojad[oa]|triste|"
    r"content[oa]|nervios[oa]|ansios[oa]|confundid[oa]|tranquil[oa]|preocupad[oa]|"
    r"dolíd[oa]|decepcionad[oa]))\b",
    re.I,
)


def extract_intent(transcript: str) -> AudioContext:
    clauses = [clause.strip() for clause in CLAUSE_BOUNDARY.split(transcript) if clause.strip()]
    return AudioContext(
        transcript=transcript,
        prior_event=next((clause for clause in clauses if EVENT.search(clause)), None),
        goal=next((clause for clause in reversed(clauses) if GOAL.search(clause)), None),
        mood=next((clause for clause in reversed(clauses) if MOOD.search(clause)), None),
    )


class AudioContextService:
    def __init__(self, model_name: str, *, device: str = "cpu", compute_type: str = "int8"):
        self.model_name = model_name
        self.device = device
        self.compute_type = compute_type
        self._model: WhisperModel | None = None
        self._load_lock = Lock()

    def _get_model(self) -> "WhisperModel":
        with self._load_lock:
            if self._model is None:
                from faster_whisper import WhisperModel

                self._model = WhisperModel(
                    self.model_name, device=self.device, compute_type=self.compute_type
                )
            return self._model

    def _transcribe(self, stream: BinaryIO) -> str:
        try:
            model = self._get_model()
            stream.seek(0)
            segments, _ = model.transcribe(
                stream, language="es", task="transcribe", vad_filter=True, beam_size=3
            )
            return " ".join(text for segment in segments if (text := segment.text.strip()))
        except Exception as exc:
            # PyAV, CTranslate2 y la descarga de pesos comparten este límite de servicio.
            raise ModelUnavailable("Whisper no pudo transcribir la nota de voz.") from exc

    def analyze(self, audio: MediaInput) -> AudioContext:
        return extract_intent(self._transcribe(audio.stream))
