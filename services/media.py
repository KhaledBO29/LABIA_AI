from dataclasses import dataclass
from pathlib import PurePath
from typing import BinaryIO

import av
from fastapi import UploadFile
from mutagen import File as read_audio
from mutagen import MutagenError
from mutagen.mp3 import MP3
from mutagen.mp4 import MP4
from mutagen.oggflac import OggFLAC
from mutagen.oggspeex import OggSpeex
from mutagen.oggopus import OggOpus
from mutagen.oggvorbis import OggVorbis
from mutagen.wave import WAVE
from PIL import Image

IMAGE_FORMATS = {
    ".png": ("PNG", {"image/png"}),
    ".jpg": ("JPEG", {"image/jpeg"}),
    ".jpeg": ("JPEG", {"image/jpeg"}),
    ".webp": ("WEBP", {"image/webp"}),
}
AUDIO_FORMATS = {
    ".ogg": ([OggOpus, OggVorbis, OggFLAC, OggSpeex], {"audio/ogg", "application/ogg"}),
    ".mp3": ([MP3], {"audio/mpeg", "audio/mp3"}),
    ".wav": ([WAVE], {"audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"}),
    ".m4a": ([MP4], {"audio/mp4", "audio/m4a", "audio/x-m4a", "video/mp4"}),
    ".webm": (None, {"audio/webm", "video/webm", "audio/webm;codecs=opus"}),
}
MAX_IMAGE_PIXELS = 25_000_000


@dataclass(frozen=True)
class MediaInput:
    stream: BinaryIO
    extension: str


class InvalidMedia(ValueError):
    pass


class MediaTooLarge(InvalidMedia):
    pass


def _validate_image(stream: BinaryIO, expected_format: str) -> None:
    with Image.open(stream, formats=[expected_format]) as image:
        if image.width * image.height > MAX_IMAGE_PIXELS:
            raise MediaTooLarge("La captura excede el límite de 25 millones de píxeles.")
        image.verify()
    stream.seek(0)
    with Image.open(stream, formats=[expected_format]) as image:
        image.load()


def validate_upload(upload: UploadFile, *, image: bool, max_bytes: int) -> MediaInput:
    extension = PurePath(upload.filename or "").suffix.lower()
    formats = IMAGE_FORMATS if image else AUDIO_FORMATS
    if extension not in formats:
        raise InvalidMedia("La extensión del archivo no está admitida para este campo.")

    expected_format, media_types = formats[extension]
    content_type = (upload.content_type or "").split(";", 1)[0].strip().lower()
    if content_type and content_type not in media_types | {"application/octet-stream"}:
        raise InvalidMedia("El tipo MIME no coincide con la extensión del archivo.")

    stream = upload.file
    stream.seek(0, 2)
    size = stream.tell()
    stream.seek(0)
    if size > max_bytes:
        raise MediaTooLarge(f"El archivo excede el límite de {max_bytes} bytes.")
    if size == 0:
        raise InvalidMedia("El archivo está vacío.")

    try:
        if image:
            _validate_image(stream, expected_format)
        elif extension == ".webm":
            with av.open(stream, mode="r") as container:
                if not container.streams.audio:
                    raise ValueError("El WebM carece de una pista de audio.")
        else:
            audio = read_audio(stream, options=expected_format)
            if audio is None or audio.info.length <= 0:
                raise ValueError("El archivo carece de audio válido.")
    except MediaTooLarge:
        raise
    except Image.DecompressionBombError as exc:
        raise MediaTooLarge("La captura excede el límite de 25 millones de píxeles.") from exc
    except (
        Image.UnidentifiedImageError,
        MutagenError,
        OSError,
        SyntaxError,
        ValueError,
        av.error.FFmpegError,
    ) as exc:
        raise InvalidMedia("El contenido no corresponde a un archivo válido del formato declarado.") from exc
    finally:
        stream.seek(0)

    return MediaInput(stream, extension)
