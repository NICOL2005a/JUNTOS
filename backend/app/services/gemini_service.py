import asyncio
import html
import logging
import re
from urllib.parse import urlparse
import httpx
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.schemas.models import (
    AssistantSuggestionItem,
    AssistantSuggestResponse,
    GeminiVideoExtractionPayload,
)
from app.services.video_downloader import DownloadedVideo, download_video

logger = logging.getLogger(__name__)


def detect_platform(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    if "tiktok.com" in host:
        return "tiktok"
    if "instagram.com" in host:
        return "instagram"
    if "youtube.com" in host or "youtu.be" in host:
        return "youtube"
    if "facebook.com" in host or "fb.watch" in host:
        return "facebook"
    return "other"


async def fetch_public_link_metadata(url: str, platform: str) -> dict:
    """Intenta recuperar título/autor/descripción pública sin fallar en links privados."""
    metadata: dict[str, str | bool | None] = {
        "oembed_title": None,
        "author_name": None,
        "page_title": None,
        "meta_description": None,
        "accessible": False,
    }
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (compatible; JuntosBot/1.0; +https://juntos.app)"
        )
    }

    oembed_endpoint: str | None = None
    oembed_params: dict[str, str] = {}
    if platform == "tiktok":
        oembed_endpoint = "https://www.tiktok.com/oembed"
        oembed_params = {"url": url}
    elif platform == "youtube":
        oembed_endpoint = "https://www.youtube.com/oembed"
        oembed_params = {"url": url, "format": "json"}

    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True, headers=headers) as client:
            if oembed_endpoint:
                try:
                    # httpx codifica la URL del video dentro del query string.
                    resp = await client.get(oembed_endpoint, params=oembed_params)
                    if resp.status_code == 200:
                        data = resp.json()
                        metadata["oembed_title"] = data.get("title")
                        metadata["author_name"] = data.get("author_name")
                        metadata["accessible"] = True
                except Exception:
                    pass

            try:
                page_resp = await client.get(url)
                if page_resp.status_code == 200 and "text/html" in page_resp.headers.get("content-type", ""):
                    text = page_resp.text[:40000]
                    title_match = re.search(r"<title[^>]*>(.*?)</title>", text, re.IGNORECASE | re.DOTALL)
                    if title_match:
                        metadata["page_title"] = html.unescape(title_match.group(1)).strip()
                    desc_match = re.search(
                        r'<meta[^>]+(?:name=["\']description["\']|property=["\']og:description["\'])[^>]+content=["\'](.*?)["\']',
                        text,
                        re.IGNORECASE | re.DOTALL,
                    )
                    if desc_match:
                        metadata["meta_description"] = html.unescape(desc_match.group(1)).strip()
                    if metadata["page_title"] or metadata["meta_description"]:
                        metadata["accessible"] = True
            except Exception:
                pass
    except Exception:
        pass

    return metadata


def _build_fallback_extraction(
    source_url: str,
    platform: str,
    metadata: dict,
    user_context: str | None,
    reason: str,
) -> GeminiVideoExtractionPayload:
    context_text = " ".join(
        p for p in [metadata.get("oembed_title"), metadata.get("meta_description"), user_context] if p
    ).strip()

    if not context_text:
        return GeminiVideoExtractionPayload(
            place_name=None,
            city_or_zone=None,
            address_hint=None,
            location_confidence="none",
            price_summary="No se especifica precio (video privado o sin acceso directo)",
            estimated_price_min=None,
            estimated_price_max=None,
            currency="MXN",
            price_notes="Completa manualmente el presupuesto estimado si conoces el costo.",
            category="General",
            what_is_there="No fue posible leer automáticamente el contenido del enlace. Puedes editar los detalles manualmente.",
            recommended_for=["amigos", "pareja"],
            suggested_title=f"Idea desde {platform.capitalize()}",
            summary="El enlace requiere revisión manual porque no expone metadatos públicos suficientes.",
            is_restricted_or_ambiguous=True,
            restriction_reason=reason,
        )

    return GeminiVideoExtractionPayload(
        place_name=None,
        city_or_zone=None,
        address_hint=None,
        location_confidence="low",
        price_summary="No se especifica precio en la vista previa",
        estimated_price_min=None,
        estimated_price_max=None,
        currency="MXN",
        price_notes="Verifica el costo real o ingrésalo manualmente.",
        category="Entretenimiento",
        what_is_there=context_text[:280],
        recommended_for=["amigos", "pareja"],
        suggested_title=(metadata.get("oembed_title") or "Plan desde video")[:70],
        summary=context_text[:240],
        is_restricted_or_ambiguous=True,
        restriction_reason=reason,
    )


async def _download_video_safely(source_url: str, platform: str) -> DownloadedVideo | None:
    """Corre yt-dlp en un hilo con un tope duro de tiempo.

    Si se pasa del tope el hilo sigue vivo (no se puede matar), así que se le
    cuelga un callback que borra el archivo temporal cuando por fin termine.
    """
    settings = get_settings()
    hard_limit = float(settings.video_download_timeout_s) + 10.0
    task = asyncio.ensure_future(asyncio.to_thread(download_video, source_url, platform))

    def _cleanup_late_result(t: asyncio.Future) -> None:
        if t.cancelled() or t.exception() is not None:
            return
        late = t.result()
        if late is not None:
            late.cleanup()

    try:
        return await asyncio.wait_for(asyncio.shield(task), timeout=hard_limit)
    except asyncio.TimeoutError:
        logger.warning("Descarga de %s superó %.0f s; se sigue solo con texto.", platform, hard_limit)
        task.add_done_callback(_cleanup_late_result)
        return None
    except Exception as exc:
        logger.warning("Fallo inesperado al descargar video de %s: %s", platform, exc)
        return None


async def _wait_until_file_active(aio_client, uploaded: types.File) -> types.File:
    """Hace polling hasta que Gemini termine de procesar el video."""
    settings = get_settings()
    loop = asyncio.get_running_loop()
    deadline = loop.time() + float(settings.gemini_file_active_timeout_s)
    delay = 1.0
    current = uploaded
    while current.state not in (types.FileState.ACTIVE, types.FileState.FAILED):
        if loop.time() >= deadline:
            raise TimeoutError(
                f"Gemini no terminó de procesar el video en {settings.gemini_file_active_timeout_s:.0f} s"
            )
        await asyncio.sleep(delay)
        delay = min(delay * 1.5, 5.0)
        current = await aio_client.files.get(name=current.name)

    if current.state != types.FileState.ACTIVE:
        raise RuntimeError(f"Gemini marcó el video como {current.state}: {current.error}")
    return current


async def extract_video_details_with_gemini(
    source_url: str,
    user_context: str | None = None,
) -> tuple[GeminiVideoExtractionPayload, dict]:
    platform = detect_platform(source_url)
    metadata = await fetch_public_link_metadata(source_url, platform)
    metadata["video_downloaded"] = False
    metadata["video_analyzed"] = False
    settings = get_settings()

    if not settings.gemini_api_key:
        fallback = _build_fallback_extraction(
            source_url,
            platform,
            metadata,
            user_context,
            "GEMINI_API_KEY no configurada en el servidor; completa o confirma lugar y precio manualmente.",
        )
        return fallback, metadata

    video: DownloadedVideo | None = None
    remote_file_name: str | None = None
    client: genai.Client | None = None

    try:
        if platform in ("tiktok", "instagram"):
            video = await _download_video_safely(source_url, platform)
            metadata["video_downloaded"] = video is not None

        client = genai.Client(api_key=settings.gemini_api_key)
        media_part: types.Part | None = None

        if platform == "youtube":
            media_part = types.Part.from_uri(file_uri=source_url, mime_type="video/*")
        elif video is not None:
            try:
                uploaded = await client.aio.files.upload(
                    file=str(video.path),
                    config=types.UploadFileConfig(
                        mime_type=video.mime_type,
                        display_name=f"juntos-{platform}-video",
                    ),
                )
                remote_file_name = uploaded.name
                # Ya está arriba: liberamos disco local de una vez.
                video.cleanup()
                active = await _wait_until_file_active(client.aio, uploaded)
                media_part = types.Part.from_uri(
                    file_uri=active.uri,
                    mime_type=active.mime_type or video.mime_type,
                )
            except Exception as exc:
                logger.warning(
                    "No se pudo preparar el video en Gemini (%s); se usa solo texto: %s",
                    platform,
                    exc,
                )
                media_part = None

        metadata["video_analyzed"] = media_part is not None and platform != "youtube"
        prompt = _build_extraction_prompt(
            source_url,
            platform,
            metadata,
            user_context,
            has_video=media_part is not None,
        )
        contents: list = [media_part, prompt] if media_part is not None else [prompt]

        response = await client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=contents,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=GeminiVideoExtractionPayload,
                temperature=0.2,
            ),
        )
        parsed = response.parsed
        if isinstance(parsed, GeminiVideoExtractionPayload):
            return parsed, metadata
        if response.text:
            return GeminiVideoExtractionPayload.model_validate_json(response.text), metadata
    except Exception as exc:
        fallback = _build_fallback_extraction(
            source_url,
            platform,
            metadata,
            user_context,
            f"No se pudo analizar el video directamente ({exc}). Puedes completar lugar y precio manualmente.",
        )
        return fallback, metadata
    finally:
        if video is not None:
            video.cleanup()
        if client is not None:
            if remote_file_name:
                try:
                    await client.aio.files.delete(name=remote_file_name)
                except Exception as exc:
                    logger.warning("No se pudo borrar el archivo remoto %s en Gemini: %s", remote_file_name, exc)
            try:
                await client.aio.aclose()
            except Exception:
                pass

    fallback = _build_fallback_extraction(
        source_url,
        platform,
        metadata,
        user_context,
        "No se obtuvo respuesta estructurada del enlace; completa los campos manualmente.",
    )
    return fallback, metadata


def _build_extraction_prompt(
    source_url: str,
    platform: str,
    metadata: dict,
    user_context: str | None,
    has_video: bool,
) -> str:
    if has_video:
        video_note = (
            "Se adjunta el video. Revisa lo que se dice en el audio, el texto que aparece en "
            "pantalla, letreros, menús y fachadas, además de los metadatos de abajo. Si el video "
            "y el caption se contradicen, da prioridad a lo que se ve o se dice en el video."
        )
    else:
        video_note = (
            "No se pudo acceder al video; trabaja solo con los metadatos de texto de abajo."
        )

    return f"""
Analiza este enlace de video para la app de citas y salidas grupales "Juntos (Citas para to2)".
URL: {source_url}
Plataforma detectada: {platform}
{video_note}
Metadatos públicos recuperados:
- Título oEmbed: {metadata.get('oembed_title')}
- Autor: {metadata.get('author_name')}
- Título HTML: {metadata.get('page_title')}
- Descripción meta: {metadata.get('meta_description')}
- Contexto adicional pegado por el usuario: {user_context or 'Ninguno'}

Reglas estrictas:
1. Extrae lugar (`place_name`, `city_or_zone`, `address_hint`, `location_confidence`), precios (`price_summary`, `estimated_price_min`, `estimated_price_max`, `currency`, `price_notes`), categoría (`category`), qué hay (`what_is_there`), público (`recommended_for`), título (`suggested_title`) y resumen (`summary`).
2. NO inventes direcciones exactas, coordenadas ni precios oficiales si no aparecen en el video o contexto.
3. Si el video es privado, bloqueado o no menciona lugar/precio claros, marca `is_restricted_or_ambiguous = true`, explica en `restriction_reason` qué faltó y usa `location_confidence = "none"` o `"low"`.
4. Responde en español natural y claro.
""".strip()


class _AssistantPayload(BaseModel):
    reply: str = Field(..., description="Respuesta cálida y útil en español.")
    suggestions: list[AssistantSuggestionItem] = Field(default_factory=list)


async def generate_assistant_suggestions(
    prompt: str,
    tastes: list[str],
    member_count: int = 2,
) -> AssistantSuggestResponse:
    settings = get_settings()
    if not settings.gemini_api_key:
        sample = [
            AssistantSuggestionItem(
                title="Tarde de Ramen & Arcade Retro",
                category="Comida",
                place_name="Zona Rosa / Roma Norte, CDMX",
                price_summary="$280 - $450 MXN por persona",
                what_is_there="Ramen artesanal, maquinitas retro, bebidas sin alcohol y ambiente Y2K.",
                match_percentage=92,
                recommended_for=["pareja", "amigos"],
                reason="Combina gustos de comida y entretenimiento grupal.",
            ),
            AssistantSuggestionItem(
                title="Picnic + Cine al Aire Libre",
                category="Cultura",
                place_name="Parque México / Cineteca",
                price_summary="$120 - $250 MXN por persona",
                what_is_there="Proyección nocturna, snacks compartidos y zona de picnic.",
                match_percentage=86,
                recommended_for=["pareja", "amigos", "familia"],
                reason="Ideal para grupos de 2 a 20 personas con presupuesto accesible.",
            ),
        ]
        return AssistantSuggestResponse(
            reply=(
                "Aquí tienes ideas pensadas para su grupo"
                f"{' (' + ', '.join(tastes) + ')' if tastes else ''}. "
                "Puedes enviar cualquiera directo a votación o al calendario."
            ),
            suggestions=sample,
        )

    full_prompt = f"""
Eres el Asistente de IA retro de la app "Juntos (Citas para to2)".
Solicitud del usuario: {prompt}
Gustos del usuario o de la Room: {', '.join(tastes) if tastes else 'Variados (comida, música, cine, paseos)'}
Tamaño aproximado del grupo: {member_count} personas (entre 2 y 20).

Propón entre 2 y 3 planes concretos con lugar realista o zona sugerida, rango de precios en MXN, qué hay en el sitio, porcentaje de coincidencia (55-99) y razón breve. No inventes teléfonos ni horarios exactos no verificados.
""".strip()

    client: genai.Client | None = None
    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = await client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=full_prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_AssistantPayload,
                temperature=0.5,
            ),
        )
        if isinstance(response.parsed, _AssistantPayload):
            return AssistantSuggestResponse(
                reply=response.parsed.reply,
                suggestions=response.parsed.suggestions,
            )
        if response.text:
            parsed = _AssistantPayload.model_validate_json(response.text)
            return AssistantSuggestResponse(reply=parsed.reply, suggestions=parsed.suggestions)
    except Exception as exc:
        logger.warning("Gemini falló al generar sugerencias del asistente: %s", exc)
    finally:
        if client is not None:
            try:
                await client.aio.aclose()
            except Exception:
                pass

    return AssistantSuggestResponse(
        reply="No pude conectar con Gemini en este momento, pero aquí tienes una recomendación base para tu salida.",
        suggestions=[
            AssistantSuggestionItem(
                title="Café de especialidad + Juegos de mesa",
                category="Comida",
                place_name="Centro / Colonia céntrica",
                price_summary="$180 - $320 MXN por persona",
                what_is_there="Cafetería amplia, mesas grandes para grupos y catálogo de juegos de mesa.",
                match_percentage=85,
                recommended_for=["amigos", "pareja", "familia"],
                reason="Funciona muy bien para romper el hielo y conversar.",
            )
        ],
    )
