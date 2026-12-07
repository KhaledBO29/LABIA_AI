from typing import TypeVar

import httpx2
from pydantic import BaseModel, SecretStr

ModelOutput = TypeVar("ModelOutput", bound=BaseModel)


class ModelServiceError(RuntimeError):
    """Fallo al ejecutar un modelo de análisis."""


class ModelUnavailable(ModelServiceError):
    """El modelo o su servidor no está disponible."""


class ModelTimeout(ModelServiceError):
    """El servidor del modelo excedió su tiempo de respuesta."""


class InvalidModelOutput(ModelServiceError):
    """El modelo completó la llamada sin devolver el contrato esperado."""


class ChatCompletionsClient:
    def __init__(
        self,
        base_url: str,
        *,
        timeout: float,
        api_key: SecretStr | None = None,
        transport: httpx2.BaseTransport | None = None,
    ):
        headers = {"Authorization": f"Bearer {api_key.get_secret_value()}"} if api_key else None
        self._http = httpx2.Client(
            base_url=f"{base_url.rstrip('/')}/",
            timeout=timeout,
            headers=headers,
            transport=transport,
            trust_env=False,
        )

    def close(self) -> None:
        self._http.close()

    def complete(
        self,
        *,
        model: str,
        system: str,
        content: str | list[dict],
        output: type[ModelOutput],
        temperature: float,
        max_tokens: int,
    ) -> ModelOutput:
        try:
            response = self._http.post(
                "chat/completions",
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": content},
                    ],
                    "response_format": {
                        "type": "json_schema",
                        "json_schema": {
                            "name": output.__name__,
                            "strict": True,
                            "schema": output.model_json_schema(),
                        },
                    },
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                },
            )
            response.raise_for_status()
        except httpx2.TimeoutException as exc:
            raise ModelTimeout("Se agotó el tiempo de respuesta del modelo.") from exc
        except httpx2.HTTPError as exc:
            raise ModelUnavailable("El servidor del modelo no está disponible.") from exc

        try:
            choice = response.json()["choices"][0]
            if choice.get("finish_reason") not in (None, "stop"):
                raise ValueError("El modelo no completó la respuesta.")
            return output.model_validate_json(choice["message"]["content"])
        except (AttributeError, IndexError, KeyError, TypeError, ValueError) as exc:
            raise InvalidModelOutput("El modelo devolvió una respuesta incompleta o inválida.") from exc
