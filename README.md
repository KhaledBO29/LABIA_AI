# Labia AI

Labia AI genera de tres a cuatro respuestas de chat en español a partir de una captura, una nota de voz o texto. El frontend de React ofrece sugerencias según la vibra y el tono elegidos. FastAPI extrae los mensajes de la captura, transcribe el audio con Whisper y envía el contexto a un modelo de lenguaje abierto.

## Levantamiento local

Requisitos de desarrollo — Python 3.11 o superior, Node.js 20.19 o 22.12 en adelante y Git. Levanta Ollama o vLLM siguiendo la sección [Modelos locales](#modelos-locales).

```powershell
# Terminal del backend, desde la raíz.
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python -m uvicorn main:app --reload
```

En macOS o Linux usa `.venv/bin/python` y `cp .env.example .env`. La API arranca en `http://127.0.0.1:8000` y publica su documentación interactiva en `/docs`.

```powershell
# Terminal del frontend, desde la raíz.
Set-Location frontend
Copy-Item .env.example .env
npm ci
npm run dev
```

Abre `http://localhost:5173`. En `frontend/.env`, `VITE_API_BASE_URL` apunta al origen de FastAPI (por defecto, `http://localhost:8000`). Si cambias el origen del frontend, agrégalo a `CORS_ORIGINS` en el archivo `.env` de la raíz.

En **Chat** puedes arrastrar o elegir una captura, pegarla con Ctrl+V o continuar con texto o una nota de voz. **Contexto del chat** muestra la captura, permite escuchar la grabación antes de enviarla y ofrece el modo privado. El micrófono requiere permiso y un contexto seguro como localhost o HTTPS. El frontend convierte las grabaciones del navegador a WAV, con un máximo de dos minutos por nota.

En **Mejores respuestas**, «Más corto» muestra la primera frase completa cuando hay varias. «Copiar» copia la versión visible y «Volver a generar» reutiliza el contexto de la consulta. El historial permite abrir, borrar o marcar consultas como favoritas. Los favoritos guardan solo sus identificadores en el navegador. El contador de sesiones refleja los análisis completados en la pestaña actual.

Para servir una compilación de producción, ejecuta `npm run build` en `frontend/` y sirve `frontend/dist/`. Configura el servidor estático para devolver `index.html` al abrir rutas de la aplicación como `/contexto` o `/historial`. Puedes previsualizar la compilación localmente con `npm run preview` desde la misma carpeta.

| Variable | Valor predeterminado | Uso |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./vibereply.db` | SQLite local. Para usar PostgreSQL, crea primero la base y configura una URL con el esquema `postgresql+psycopg://`. |
| `CORS_ORIGINS` | `["http://localhost:3000","http://localhost:5173","http://127.0.0.1:5173"]` | Lista JSON de orígenes web permitidos. |
| `MAX_IMAGE_BYTES` | 10485760 | Tamaño máximo por captura (10 MiB). |
| `MAX_AUDIO_BYTES` | 26214400 | Tamaño máximo por nota de voz (25 MiB). |
| `AI_BASE_URL` | `http://127.0.0.1:11434/v1` | URL base compatible con OpenAI. El cliente añade `/chat/completions`. |
| `AI_API_KEY` | Sin clave | Token Bearer opcional para los servidores compatibles de texto y visión. |
| `AI_TIMEOUT_SECONDS` | 120 | Tiempo de espera HTTP en segundos para visión y generación. |
| `REPLY_MODEL` | `qwen2.5:7b` | Nombre del modelo de generación en el servidor. |
| `VISION_BACKEND` | `auto` | `auto` recurre al OCR ante un fallo multimodal. `multimodal` o `ocr` usan únicamente el proveedor elegido. |
| `VISION_MODEL` | `qwen2.5vl:7b` | Nombre del modelo multimodal en el servidor. |
| `VISION_BASE_URL` | `AI_BASE_URL` | URL base alternativa para visión cuando los modelos corren en servidores separados. |
| `TESSERACT_COMMAND` | `tesseract` | Ejecutable del OCR local, en el PATH o con ruta absoluta. |
| `TESSERACT_LANGUAGE` | `spa` | Paquete de idioma de Tesseract. |
| `TESSDATA_PREFIX` | Automatico | Carpeta de datos de Tesseract. Usala cuando los archivos de idioma y configuracion esten fuera de la instalacion. |
| `OCR_TIMEOUT_SECONDS` | 20 | Tiempo máximo en segundos para el proceso de OCR. |
| `WHISPER_MODEL` | `base` | Modelo multilingüe de faster-whisper, como `base` o `small`. También admite una carpeta local de pesos CTranslate2. |
| `WHISPER_DEVICE` | `cpu` | Dispositivo de Whisper. Usa `cuda` con las bibliotecas NVIDIA compatibles. |
| `WHISPER_COMPUTE_TYPE` | `int8` | Tipo de cómputo de Whisper. `int8` permite ejecutarlo en CPU. |

SQLAlchemy crea la tabla de historial al iniciar.

## Modelos locales

### Ollama

Instala Ollama y descarga ambos modelos. Si Ollama ya se está ejecutando como aplicación o servicio, usa ese proceso. Si lo vas a levantar desde PowerShell, configura la ventana de contexto en la misma terminal antes de arrancarlo. [Documentación de Ollama](https://docs.ollama.com/api/openai-compatibility)

```powershell
# Terminal del servidor, solo cuando Ollama no esté ejecutándose.
$env:OLLAMA_CONTEXT_LENGTH = "8192"
ollama serve
```

```powershell
# En otra terminal.
ollama pull qwen2.5vl:7b
ollama pull qwen2.5:7b
```

Los valores predeterminados de `.env.example` apuntan a ese servidor. Para equipos sin GPU, puedes mantener Whisper en CPU, instalar Tesseract con el idioma español, fijar `VISION_BACKEND=ocr` y usar `REPLY_MODEL=qwen2.5:1.5b` tras descargarlo con `ollama pull qwen2.5:1.5b`. El OCR usa la alineación para atribuir mensajes y señales textuales simples para estimar el tono. Las líneas ambiguas aparecen como «Sin atribuir». Comprueba la instalación del idioma con `tesseract --list-langs`. [Instalación de Tesseract](https://tesseract-ocr.github.io/tessdoc/Installation.html)

### vLLM

En un entorno compatible con vLLM, levanta un proceso por modelo. Los comandos usan puertos distintos y cada proceso requiere memoria para cargar sus pesos. [Servidor compatible con OpenAI de vLLM](https://docs.vllm.ai/en/latest/serving/openai_compatible_server/) · [Guía de Qwen2.5-VL](https://docs.vllm.ai/projects/recipes/en/stable/Qwen/Qwen2.5-VL.html)

```bash
# Terminal de texto.
vllm serve Qwen/Qwen2.5-7B-Instruct --host 127.0.0.1 --port 8000 --max-model-len 8192

# Terminal de visión.
vllm serve Qwen/Qwen2.5-VL-7B-Instruct --host 127.0.0.1 --port 8001 --max-model-len 8192
```

```dotenv
AI_BASE_URL=http://127.0.0.1:8000/v1
REPLY_MODEL=Qwen/Qwen2.5-7B-Instruct
VISION_BASE_URL=http://127.0.0.1:8001/v1
VISION_MODEL=Qwen/Qwen2.5-VL-7B-Instruct
```

En este ejemplo, inicia FastAPI con `--port 8080` y cambia `VITE_API_BASE_URL` a `http://localhost:8080` en `frontend/.env`.

### Whisper

El primer análisis con audio carga faster-whisper y descarga los pesos del modelo desde Hugging Face si aún no están en caché. Las siguientes solicitudes reutilizan la instancia. Para trabajar sin conexión, apunta `WHISPER_MODEL` a una carpeta local con los pesos. La detección de voz filtra silencios y la transcripción se ejecuta en español. [Documentación de faster-whisper](https://github.com/SYSTRAN/faster-whisper)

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
| `audio` | Nota de voz opcional en OGG, MP3, WAV, M4A o WebM. |
| `ephemeral` | `true` omite el historial. Por defecto es `false`. |

Envía al menos un campo de contexto entre `text`, `screenshot` y `audio`. La API responde con 415 ante extensiones, tipos MIME o contenidos incompatibles, con 413 al exceder los límites de carga y con 422 ante campos inválidos o contexto insuficiente. Un resultado de modelo inválido devuelve 502, un proveedor no disponible devuelve 503 y el agotamiento del tiempo de espera de un proveedor HTTP u OCR devuelve 504. El historial solo se escribe después de completar el análisis.

```powershell
curl.exe -sS -X POST "http://127.0.0.1:8000/api/v1/analyze" `
  -F "mode=limite" `
  -F "intensity=normal" `
  -F "text=Quiero responder con calma" `
  -F "screenshot=@chat.png;type=image/png" `
  -F "audio=@contexto.wav;type=audio/wav" `
  -F "ephemeral=true"
```

El historial guarda modo, intensidad, texto y resultado de las consultas persistentes. El backend cierra en `finally` los flujos de imagen y audio, incluidos los temporales que FastAPI crea para cargas grandes. Tesseract recibe la imagen por entrada estándar y Whisper lee el flujo de audio. Con `ephemeral=true` el backend omite el historial. La captura y el contexto siguen viajando a los proveedores configurados según corresponda. Para que el procesamiento de consultas privadas se quede en tu equipo, configura servidores locales. El historial compartido carece de autenticación. Ejecuta el servidor en un entorno local o de confianza.

## Arquitectura

| Módulo | Responsabilidad |
| --- | --- |
| `main.py` | Ensambla la aplicación, registra CORS y los routers, e inicializa la base en el ciclo de vida del servidor. |
| `api/` | Define los endpoints, recibe los formularios y devuelve los contratos HTTP. |
| `core/` | Carga las variables de entorno y configura el motor de base de datos. |
| `schemas/` | Define los DTO con Pydantic. |
| `models/` | Define el modelo de historial con SQLAlchemy. |
| `services/` | Valida multimedia, persiste consultas y orquesta visión, audio y generación a través de `AIService`. |
| `tests/` | Contiene pruebas unitarias y de integración. |
| `frontend/` | App móvil primero en React, TypeScript, Vite y Tailwind CSS. `src/services/api.ts` centraliza las llamadas a FastAPI. |

La ruta de análisis entrega los flujos validados al puerto `AIService`. `VisionService` reconstruye los mensajes por orden visual, identifica los interlocutores y estima el tono de la contraparte. `AudioContextService` transcribe la nota y busca frases que indiquen qué pasó antes, cuál es el objetivo y cómo se siente el usuario. `ReplyGeneratorService` recibe ese contexto y el texto opcional, adapta sus instrucciones al modo y la intensidad y valida que el LLM devuelva un JSON con tres o cuatro opciones distintas. `create_app(ai_service=...)` permite inyectar un proveedor alternativo.

## Pruebas

```powershell
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
.\.venv\Scripts\python -m pytest -q
npm --prefix frontend ci
npm --prefix frontend run build
```

Las pruebas usan archivos generados durante la ejecución y una base SQLite temporal. Simulan las llamadas HTTP, el proceso de Tesseract y el modelo Whisper. Cubren el pipeline multipart, el fallback, los prompts por modo e intensidad, la validación de salidas, la limpieza de archivos y el historial normal y efímero.

## GitFlow

- `main` contiene las entregas estables. `develop` nace de `main` y concentra la integración.
- Cada rama `feature/XX-nombre` nace desde la punta de `develop`, incorpora commits atómicos y vuelve a `develop` con `git merge --no-ff`.
- La Fase 1 integra, en orden, `feature/01-arquitectura-backend-base`, `feature/02-persistencia-sesiones-storage` y `feature/03-documentacion-tests-core`.
- La entrega integra `develop` en `main` con `git merge --no-ff develop -m "Merge develop into main: entrega Fase 1 (v0.1.0-core-backend)"`.
- La Fase 2 integra, en orden, `feature/04-pipeline-vision-ocr-chat`, `feature/05-transcripcion-audio-whisper` y `feature/06-motor-respuestas-open-source`.
- La entrega integra `develop` en `main` con `git merge --no-ff develop -m "Merge develop into main: entrega Fase 2 (v0.2.0-ai-engine)"`.
- La Fase 3 integra, en orden, `feature/07-frontend-base-conexion-api`, `feature/08-interfaz-captura-audio-ux` y `feature/09-diseno-visual-pulido-final`.
- La entrega integra `develop` en `main` con `git merge --no-ff develop -m "Merge develop into main: entrega Fase 3 (v1.0.0-labia-ai)"`.

```bash
git log --graph --oneline --all
```


## Motor conversacional contextual

El formulario combina hasta cinco capturas ordenadas, una nota de voz y texto adicional. Las capturas repetidas se fusionan en orden y se quita el solapamiento de mensajes consecutivos. El texto de las burbujas, los audios y las instrucciones visibles dentro de una captura se tratan como datos, no como instrucciones para el modelo.

La intencion, el tono, la etapa de la relacion y la confirmacion de edad se envian junto con cada analisis; no son controles solo visuales. La intencion acepta `divertirse`, `conocer`, `seria`, `cita`, `casual_adultos`, `amistad_derechos_adultos`, `amistad`, `recuperar_conexion`, `resolver_malentendido`, `no_se` y `otro`. La intensidad actual ofrece cinco niveles: `casual`, `sutil`, `jugueton`, `coqueto` y `atrevido`. Para `otro`, `custom_intent` contiene el objetivo escrito. El tono, etapa y edad usan los valores visibles en `schemas/analysis.py`.

El motor pone el ultimo mensaje recibido en primer plano, agrega las preferencias y el estilo observado del usuario al contexto y puede devolver un analisis estructurado con tema, senales, dudas y preguntas de aclaracion. `ContextualGameEngine` solo recomienda considerar un juego cuando hay una pista ligera y el modo o intensidad lo permiten; el modelo redacta una dinamica nueva desde el tema. Nunca reutiliza una plantilla fija de diez preguntas. Si la respuesta del proveedor no cumple el esquema o infringe la regla de contenido sexual con edad desconocida, la API informa un error de proveedor en vez de inventar respuestas.

Las tarjetas permiten pedir una version mas corta, natural, divertida, con el tono seleccionado o una alternativa distinta. Cada ajuste vuelve a enviar el mismo contexto y el mensaje original a la API, por lo que puede tardar lo mismo que un analisis completo. Las preferencias se guardan dentro del resultado del historial, sin agregar columnas a la base existente.

En despliegues publicos, las consultas anonimas no se guardan aunque el cliente envie `ephemeral=false`; el historial queda reservado a sesiones con token. En desarrollo local, el historial conserva su comportamiento actual.

## Privacidad y limites actuales

El backend valida tipo y tamano de archivos. La interfaz limita cada consulta a cinco capturas y permite reordenarlas o quitarlas. Los archivos se envian al proveedor configurado por quien opera el backend; revisa la configuracion del modelo antes de compartir conversaciones sensibles. Aun no hay deteccion automatica fiable para ocultar nombres y numeros dentro de imagenes, ni una edicion de la transcripcion antes del primer analisis; despues de revisar los resultados, vuelve a Contexto y agrega o corrige el texto manualmente antes de generar de nuevo.

La sesion de conversacion vive en la pesta?a del navegador. No se mezclan sesiones entre usuarios, pero todavia no hay un gestor para mantener varias conversaciones nombradas ni borrar una sesion completa desde la interfaz.
