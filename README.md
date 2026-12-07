# VibeReply

Backend para generar opciones de respuesta a partir de una captura de chat, una nota de voz o texto. En la Fase 1, `MockAIService` ofrece tres respuestas de ejemplo según el modo y la intensidad. Los campos de transcripción y resumen contienen marcadores de simulación cuando se adjuntan archivos.

## Levantamiento local

Requisitos de desarrollo — Python 3.11 o superior y Git.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python -m uvicorn main:app --reload
```

En macOS o Linux usa `.venv/bin/python` y `cp .env.example .env`. La API arranca en `http://127.0.0.1:8000` y publica su documentación interactiva en `/docs`.

| Variable | Valor predeterminado | Uso |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./vibereply.db` | SQLite local. Para usar PostgreSQL, crea primero la base y configura una URL con el esquema `postgresql+psycopg://`. |
| `CORS_ORIGINS` | `["http://localhost:3000","http://localhost:5173"]` | Lista JSON de orígenes web permitidos. |
| `MAX_IMAGE_BYTES` | 10485760 | Tamaño máximo por captura (10 MiB). |
| `MAX_AUDIO_BYTES` | 26214400 | Tamaño máximo por nota de voz (25 MiB). |

SQLAlchemy crea la tabla de historial al iniciar.

## API

| Método y ruta | Comportamiento |
| --- | --- |
| `GET /api/v1/health` | Devuelve `{"status":"ok"}`. |
| `POST /api/v1/analyze` | Recibe un formulario y devuelve una `AnalysisResponse` con `chat_transcription`, `audio_context_summary` y `replies`. Cada opción contiene `approach`, `suggested_message` y `subtext`. |
| `GET /api/v1/history` | Lista las consultas guardadas, de la más reciente a la más antigua. Acepta `limit` (1–100, 50 por defecto) y `offset` (0 por defecto). |
| `DELETE /api/v1/history/{id}` | Elimina la consulta por UUID y responde con 204. Si la consulta no existe, devuelve 404. |

Para adjuntar archivos, envía `multipart/form-data` con estos campos.

| Campo | Valores |
| --- | --- |
| `mode` | Obligatorio. `ligue`, `reclamo`, `limite` o `humor`. |
| `intensity` | Obligatorio. `tranquilo`, `normal` o `directo`. |
| `text` | Texto opcional de hasta 4000 caracteres. |
| `screenshot` | Captura opcional en PNG, JPG/JPEG o WebP, de hasta 25 millones de píxeles. |
| `audio` | Nota de voz opcional en OGG, MP3, WAV o M4A. |
| `ephemeral` | `true` omite el historial. Por defecto es `false`. |

Envía al menos un campo de contexto entre `text`, `screenshot` y `audio`. La API responde con 415 ante extensiones, tipos MIME o contenidos incompatibles, con 413 cuando se exceden los límites de carga y con 422 ante campos inválidos o falta de contexto.

```powershell
curl.exe -sS -X POST "http://127.0.0.1:8000/api/v1/analyze" `
  -F "mode=limite" `
  -F "intensity=normal" `
  -F "text=Quiero responder con calma" `
  -F "screenshot=@chat.png;type=image/png" `
  -F "audio=@contexto.wav;type=audio/wav" `
  -F "ephemeral=true"
```

El historial guarda modo, intensidad, texto y resultado de las consultas persistentes. FastAPI cierra los archivos de carga al finalizar la solicitud, incluidos los archivos temporales que usa para las cargas grandes. Con `ephemeral=true` se procesa la consulta durante la solicitud sin escribir una entrada en la base. El historial de esta fase es compartido y carece de autenticación. Ejecuta el servidor en un entorno local o de confianza.

## Arquitectura

| Módulo | Responsabilidad |
| --- | --- |
| `main.py` | Ensambla la aplicación, registra CORS y los routers, e inicializa la base en el ciclo de vida del servidor. |
| `api/` | Define los endpoints, recibe los formularios y devuelve los contratos HTTP. |
| `core/` | Carga las variables de entorno y configura el motor de base de datos. |
| `schemas/` | Define los DTO con Pydantic. |
| `models/` | Define el modelo de historial con SQLAlchemy. |
| `services/` | Valida multimedia, persiste consultas e implementa el puerto `AIService`. |
| `tests/` | Contiene pruebas unitarias y de integración. |

La ruta de análisis entrega los flujos validados al puerto `AIService`. La función `create_app(ai_service=...)` permite inyectar otro proveedor. Los flujos se entregan al inicio del archivo y están disponibles durante la llamada a `analyze`. Este puerto es el punto de integración de la transcripción, el análisis visual y la generación con modelos de código abierto en la Fase 2.

## Pruebas

```powershell
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
.\.venv\Scripts\python -m pytest -q
```

Las pruebas usan archivos generados durante la ejecución y una base SQLite temporal. Cubren carga multipart, formatos inválidos, límites, cierre de archivos, historial persistente, modo efímero y borrado.

## GitFlow

- `main` contiene las entregas estables. `develop` nace de `main` y concentra la integración.
- Cada rama `feature/XX-nombre` nace desde la punta de `develop`, incorpora commits atómicos y vuelve a `develop` con `git merge --no-ff`.
- La Fase 1 integra, en orden, `feature/01-arquitectura-backend-base`, `feature/02-persistencia-sesiones-storage` y `feature/03-documentacion-tests-core`.
- La entrega integra `develop` en `main` con `git merge --no-ff develop -m "Merge develop into main: entrega Fase 1 (v0.1.0-core-backend)"`.

```bash
git log --graph --oneline --all
```
