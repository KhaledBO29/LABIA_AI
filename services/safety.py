import re
import unicodedata

from schemas.analysis import AnalysisRequest, ReplyOption
from services.model_client import InvalidModelOutput

_EXPLICIT = re.compile(
    r"\b(?:sexo|sexual|desnud\w*|nudes?|orgasm\w*|penetr\w*|masturb\w*|follar|sexte\w*)\b",
    re.IGNORECASE,
)


class ResponseSafetyValidator:
    def validate(self, request: AnalysisRequest, replies: list[ReplyOption]) -> None:
        if request.age_status == "ambos_adultos":
            return
        for reply in replies:
            normalized = unicodedata.normalize("NFD", reply.suggested_message.casefold())
            text = "".join(char for char in normalized if not unicodedata.combining(char))
            if _EXPLICIT.search(text):
                raise InvalidModelOutput("El modelo genero contenido sexual sin edades confirmadas.")
