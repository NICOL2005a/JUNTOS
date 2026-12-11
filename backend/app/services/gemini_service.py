import html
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
    if platform == "tiktok":
        oembed_endpoint = f"https://www.tiktok.com/oembed?url={url}"
    elif platform == "youtube":
        oembed_endpoint = f"https://www.youtube.com/oembed?url={url}&format=json"

    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True, headers=headers) as client:
            if oembed_endpoint:
                try:
                    resp = await client.get(oembed_endpoint)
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


async def extract_video_details_with_gemini(
    source_url: str,
    user_context: str | None = None,
) -> tuple[GeminiVideoExtractionPayload, dict]:
    platform = detect_platform(source_url)
    metadata = await fetch_public_link_metadata(source_url, platform)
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

    prompt = f"""
Analiza este enlace de video para la app de citas y salidas grupales "Juntos (Citas para to2)".
URL: {source_url}
Plataforma detectada: {platform}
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

    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        contents: list = [prompt]
        if platform == "youtube":
            contents.insert(
                0,
                types.Part.from_uri(file_uri=source_url, mime_type="video/*"),
            )

        response = client.models.generate_content(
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

    fallback = _build_fallback_extraction(
        source_url,
        platform,
        metadata,
        user_context,
        "No se obtuvo respuesta estructurada del enlace; completa los campos manualmente.",
    )
    return fallback, metadata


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

    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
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
