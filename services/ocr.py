import csv
import os
import re
import subprocess
from dataclasses import dataclass, field
from io import StringIO

from schemas.context import ChatMessage, ChatTone, Speaker, VisionContext
from services.model_client import InvalidModelOutput, ModelTimeout, ModelUnavailable


@dataclass
class OCRLine:
    left: int
    top: int
    right: int
    words: list[str] = field(default_factory=list)

    def add(self, text: str, left: int, top: int, right: int) -> None:
        self.left = min(self.left, left)
        self.top = min(self.top, top)
        self.right = max(self.right, right)
        self.words.append(text)


UI_LINE = re.compile(r"(?:\d{1,2}[:.]\d{2}(?:\s*[ap]\.?\s*m\.?)?\s*[✓✔]*|hoy|ayer|en línea)", re.I)
TONE_PATTERNS: tuple[tuple[ChatTone, str], ...] = (
    ("sarcasmo", r"\b(?:sí,? cómo no|claro,? segurísimo)\b"),
    ("reclamo", r"\b(?:me molestó|no me parece bien|me dejaste esperando)\b"),
    ("interés", r"\b(?:me gustas|quiero verte|me encantaría verte)\b"),
    ("duda", r"\b(?:no sé si|no estoy segur[oa]|tengo dudas)\b"),
    ("frialdad", r"^\s*(?:ok|vale|ajá|como quieras)[.!\s]*$"),
)


def parse_tesseract_tsv(tsv: str, width: int) -> VisionContext:
    groups: dict[tuple[str, ...], OCRLine] = {}
    for row in csv.DictReader(StringIO(tsv), delimiter="\t", quoting=csv.QUOTE_NONE):
        text = row["text"].strip()
        if row["level"] != "5" or not text or float(row["conf"]) < 35:
            continue
        key = tuple(row[name] for name in ("page_num", "block_num", "par_num", "line_num"))
        left = int(row["left"])
        top = int(row["top"])
        right = left + int(row["width"])
        groups.setdefault(key, OCRLine(left, top, right)).add(text, left, top, right)

    messages = []
    for line in sorted(groups.values(), key=lambda line: (line.top, line.left)):
        text = " ".join(line.words)
        if UI_LINE.fullmatch(text):
            continue
        margin_delta = line.left - (width - line.right)
        speaker: Speaker = "Sin atribuir"
        if margin_delta >= width * 0.14:
            speaker = "Tú"
        elif margin_delta <= -width * 0.14:
            speaker = "Ell@"
        messages.append(ChatMessage(speaker=speaker, text=text[:3000]))

    messages = messages[-80:]
    tone: ChatTone | None = None
    for message in reversed(messages):
        if message.speaker == "Ell@":
            tone = next(
                (label for label, pattern in TONE_PATTERNS if re.search(pattern, message.text, re.I)),
                "neutral",
            )
            break
    return VisionContext(messages=messages, tone=tone)


class TesseractOCR:
    def __init__(
        self, command: str, language: str, timeout: float, tessdata_prefix: str | None = None
    ):
        self.command = command
        self.language = language
        self.timeout = timeout
        self.tessdata_prefix = tessdata_prefix

    def extract(self, image_bytes: bytes, width: int) -> VisionContext:
        try:
            options = {}
            if self.tessdata_prefix:
                options["env"] = {**os.environ, "TESSDATA_PREFIX": self.tessdata_prefix}
            result = subprocess.run(
                [self.command, "stdin", "stdout", "-l", self.language, "--psm", "11", "tsv"],
                input=image_bytes,
                capture_output=True,
                timeout=self.timeout,
                check=True,
                **options,
            )
        except subprocess.TimeoutExpired as exc:
            raise ModelTimeout("Se agotó el tiempo de OCR local.") from exc
        except (OSError, subprocess.CalledProcessError) as exc:
            raise ModelUnavailable("Tesseract o su paquete de idioma no está disponible.") from exc

        try:
            tsv = result.stdout.decode("utf-8")
            if not tsv.startswith("level\t"):
                raise ValueError("Salida TSV inválida.")
            return parse_tesseract_tsv(tsv, width)
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            raise InvalidModelOutput("El OCR local devolvió datos inválidos.") from exc
