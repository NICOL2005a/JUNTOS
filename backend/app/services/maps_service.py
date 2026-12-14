from urllib.parse import quote_plus
import httpx

from app.core.config import get_settings


def build_google_maps_url(query: str, lat: float | None = None, lng: float | None = None) -> str:
    if lat is not None and lng is not None:
        return f"https://www.google.com/maps/search/?api=1&query={lat},{lng}"
    return f"https://www.google.com/maps/search/?api=1&query={quote_plus(query)}"


def build_google_directions_url(origin: str, destination: str, mode: str = "driving") -> str:
    return (
        "https://www.google.com/maps/dir/?api=1"
        f"&origin={quote_plus(origin)}"
        f"&destination={quote_plus(destination)}"
        f"&travelmode={quote_plus(mode)}"
    )


async def geocode_place(
    place_name: str | None,
    city_or_zone: str | None = None,
    address_hint: str | None = None,
) -> dict:
    parts = [p for p in [place_name, address_hint, city_or_zone] if p]
    query = ", ".join(parts).strip()
    if not query:
        return {
            "formatted_address": None,
            "latitude": None,
            "longitude": None,
            "map_url": None,
        }

    settings = get_settings()
    if not settings.maps_api_key:
        return {
            "formatted_address": query,
            "latitude": None,
            "longitude": None,
            "map_url": build_google_maps_url(query),
        }

    url = "https://maps.googleapis.com/maps/api/geocode/json"
    # region=mx sesga los resultados hacia México (no excluye otros países).
    params = {"address": query, "key": settings.maps_api_key, "language": "es", "region": "mx"}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
        results = data.get("results") or []
        if not results:
            return {
                "formatted_address": query,
                "latitude": None,
                "longitude": None,
                "map_url": build_google_maps_url(query),
            }
        top = results[0]
        loc = top.get("geometry", {}).get("location", {})
        lat = loc.get("lat")
        lng = loc.get("lng")
        formatted = top.get("formatted_address") or query
        return {
            "formatted_address": formatted,
            "latitude": lat,
            "longitude": lng,
            "map_url": build_google_maps_url(formatted, lat, lng),
        }
    except Exception:
        return {
            "formatted_address": query,
            "latitude": None,
            "longitude": None,
            "map_url": build_google_maps_url(query),
        }


async def calculate_eta(origin: str, destination: str, mode: str = "driving") -> dict:
    settings = get_settings()
    geo = await geocode_place(destination)
    route_url = build_google_directions_url(origin, destination, mode)
    map_url = geo.get("map_url") or build_google_maps_url(destination)

    if not settings.maps_api_key:
        return {
            "origin": origin,
            "destination": destination,
            "formatted_address": geo.get("formatted_address"),
            "latitude": geo.get("latitude"),
            "longitude": geo.get("longitude"),
            "duration_text": "18 - 25 min (estimado; configura MAPS_API_KEY para tráfico en vivo)",
            "distance_text": "Aprox. 6.5 km",
            "map_url": map_url,
            "route_url": route_url,
        }

    url = "https://maps.googleapis.com/maps/api/distancematrix/json"
    params = {
        "origins": origin,
        "destinations": destination,
        "mode": mode,
        "language": "es",
        "key": settings.maps_api_key,
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
        rows = data.get("rows") or []
        element = rows[0]["elements"][0] if rows and rows[0].get("elements") else {}
        if element.get("status") == "OK":
            duration_text = element["duration"]["text"]
            distance_text = element["distance"]["text"]
        else:
            duration_text = "No disponible para esa ruta"
            distance_text = "No disponible"
        return {
            "origin": origin,
            "destination": destination,
            "formatted_address": geo.get("formatted_address"),
            "latitude": geo.get("latitude"),
            "longitude": geo.get("longitude"),
            "duration_text": duration_text,
            "distance_text": distance_text,
            "map_url": map_url,
            "route_url": route_url,
        }
    except Exception:
        return {
            "origin": origin,
            "destination": destination,
            "formatted_address": geo.get("formatted_address"),
            "latitude": geo.get("latitude"),
            "longitude": geo.get("longitude"),
            "duration_text": "No disponible temporalmente",
            "distance_text": "N/D",
            "map_url": map_url,
            "route_url": route_url,
        }
