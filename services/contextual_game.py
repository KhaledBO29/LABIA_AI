import re
import unicodedata
from dataclasses import dataclass

from schemas.analysis import AnalysisMode, AnalysisRequest, Intensity

_BOUNDARY = re.compile(
    r"\b(?:no quiero|no me interesa|no insistas|dejame en paz|me incomoda|"
    r"no me siento comoda|no me siento comodo|necesito espacio|lo siento|perdon)\b",
    re.IGNORECASE,
)
_PLAYFUL = re.compile(
    r"\b(?:ja{2,}|je{2,}|antojo|ganas de|salchipapa|comida|postre|"
    r"plan|pelicula|musica|mascota|viaje|juego)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class GameCue:
    consider_game: bool
    topic: str | None
    reason: str


class ContextualGameEngine:
    """Marks when a playful follow-up may fit; the language model writes it from context."""

    def evaluate(self, request: AnalysisRequest, last_received: str | None) -> GameCue:
        if not last_received:
            return GameCue(False, None, "No se detecta un mensaje reciente de la otra persona.")
        normalized = "".join(
            char for char in unicodedata.normalize("NFD", last_received.casefold())
            if not unicodedata.combining(char)
        )
        if request.mode in {AnalysisMode.RECLAMO, AnalysisMode.LIMITE}:
            return GameCue(False, last_received, "El modo elegido requiere claridad o cuidado.")
        if _BOUNDARY.search(normalized):
            return GameCue(False, last_received, "El mensaje puede expresar un limite o incomodidad.")
        playful_mode = request.mode == AnalysisMode.HUMOR or request.intensity in {
            Intensity.JUGUETON, Intensity.CASUAL,
        }
        contextual_hook = bool(_PLAYFUL.search(normalized))
        return GameCue(
            consider_game=playful_mode and contextual_hook,
            topic=last_received,
            reason="Hay una pista ligera para continuar desde el tema actual."
            if playful_mode and contextual_hook
            else "No hay una pista suficiente para proponer una dinamica.",
        )
