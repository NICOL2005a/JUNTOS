import re
from urllib.parse import quote_plus
import httpx

from app.core.config import get_settings

_TAG_RE = re.compile(r"<[^>]+>")


def _strip_html(raw: str) -> str:
    text = _TAG_RE.sub(" ", raw or "")
    return " ".join(text.split()).strip()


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


async def _nominatim_geocode(query: str) -> dict | None:
    url = "https://nominatim.openstreetmap.org/search"
    params = {"q": query, "format": "json", "limit": 1, "countrycodes": "mx"}
    headers = {"User-Agent": "JuntosApp/1.0"}
    try:
        async with httpx.AsyncClient(timeout=8.0, headers=headers) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            items = resp.json()
        if not items:
            return None
        top = items[0]
        return {
            "formatted_address": top.get("display_name") or query,
            "latitude": float(top["lat"]),
            "longitude": float(top["lon"]),
        }
    except Exception:
        return None


def _parse_lat_lng(raw: str) -> tuple[float, float] | None:
    parts = [p.strip() for p in (raw or "").split(",")]
    if len(parts) != 2:
        return None
    try:
        return float(parts[0]), float(parts[1])
    except ValueError:
        return None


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

    coords = _parse_lat_lng(query)
    if coords:
        lat, lng = coords
        return {
            "formatted_address": query,
            "latitude": lat,
            "longitude": lng,
            "map_url": build_google_maps_url(query, lat, lng),
        }

    settings = get_settings()
    if settings.maps_api_key:
        url = "https://maps.googleapis.com/maps/api/geocode/json"
        params = {"address": query, "key": settings.maps_api_key, "language": "es", "region": "mx"}
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(url, params=params)
                resp.raise_for_status()
                data = resp.json()
            results = data.get("results") or []
            if results:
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
            pass

    nom = await _nominatim_geocode(query)
    if nom:
        return {
            **nom,
            "map_url": build_google_maps_url(nom["formatted_address"], nom["latitude"], nom["longitude"]),
        }

    return {
        "formatted_address": query,
        "latitude": None,
        "longitude": None,
        "map_url": build_google_maps_url(query),
    }


def _format_osrm_step(step: dict) -> str:
    maneuver = step.get("maneuver") or {}
    m_type = maneuver.get("type") or ""
    modifier = maneuver.get("modifier") or ""
    name = (step.get("name") or "").strip()
    dist_m = int(round(step.get("distance") or 0))
    dist_txt = f"{dist_m} m" if dist_m < 1000 else f"{dist_m / 1000:.1f} km"

    dir_map = {
        "left": "Gira a la izquierda",
        "right": "Gira a la derecha",
        "slight left": "Mantente a la izquierda",
        "slight right": "Mantente a la derecha",
        "sharp left": "Vuelta cerrada a la izquierda",
        "sharp right": "Vuelta cerrada a la derecha",
        "uturn": "Da vuelta en U",
        "straight": "Sigue derecho",
    }
    if m_type == "depart":
        action = "Sal"
    elif m_type == "arrive":
        return "Llega a tu destino"
    elif m_type == "roundabout":
        action = "Toma la glorieta"
    else:
        action = dir_map.get(modifier, "Continúa")

    via = f" por {name}" if name else ""
    return f"{action}{via} ({dist_txt})"


async def _osrm_route(
    origin_geo: dict,
    dest_geo: dict,
    mode: str,
) -> tuple[str, str, list[str]] | None:
    o_lat, o_lng = origin_geo.get("latitude"), origin_geo.get("longitude")
    d_lat, d_lng = dest_geo.get("latitude"), dest_geo.get("longitude")
    if o_lat is None or o_lng is None or d_lat is None or d_lng is None:
        return None

    profile = "foot" if mode == "walking" else "driving"
    url = f"https://router.project-osrm.org/route/v1/{profile}/{o_lng},{o_lat};{d_lng},{d_lat}"
    params = {"overview": "false", "steps": "true"}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
        routes = data.get("routes") or []
        if not routes:
            return None
        route = routes[0]
        dur_min = max(1, int(round((route.get("duration") or 0) / 60)))
        if mode == "transit":
            dur_min = max(dur_min + 8, int(round(dur_min * 1.45)))
            duration_text = f"~{dur_min} min (transporte aprox.)"
        elif mode == "walking":
            duration_text = f"{dur_min} min caminando"
        else:
            duration_text = f"{dur_min} min en auto"
        dist_km = (route.get("distance") or 0) / 1000.0
        distance_text = f"{dist_km:.1f} km"
        steps: list[str] = []
        for leg in route.get("legs") or []:
            for st in leg.get("steps") or []:
                label = _format_osrm_step(st)
                if label:
                    steps.append(label)
        return duration_text, distance_text, steps[:12]
    except Exception:
        return None


async def calculate_eta(origin: str, destination: str, mode: str = "driving") -> dict:
    settings = get_settings()
    route_url = build_google_directions_url(origin, destination, mode)

    if settings.maps_api_key:
        dir_url = "https://maps.googleapis.com/maps/api/directions/json"
        params = {
            "origin": origin,
            "destination": destination,
            "mode": mode,
            "language": "es",
            "region": "mx",
            "key": settings.maps_api_key,
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(dir_url, params=params)
                resp.raise_for_status()
                data = resp.json()
            if data.get("status") == "OK" and data.get("routes"):
                leg = data["routes"][0]["legs"][0]
                end_loc = leg.get("end_location") or {}
                start_loc = leg.get("start_location") or {}
                d_lat, d_lng = end_loc.get("lat"), end_loc.get("lng")
                formatted = leg.get("end_address") or destination
                steps = [
                    f"{_strip_html(st.get('html_instructions', ''))} ({(st.get('distance') or {}).get('text', '')})".strip()
                    for st in (leg.get("steps") or [])[:12]
                    if _strip_html(st.get("html_instructions", ""))
                ]
                return {
                    "origin": origin,
                    "destination": destination,
                    "formatted_address": formatted,
                    "latitude": d_lat,
                    "longitude": d_lng,
                    "origin_lat": start_loc.get("lat"),
                    "origin_lng": start_loc.get("lng"),
                    "duration_text": (leg.get("duration") or {}).get("text", "Disponible"),
                    "distance_text": (leg.get("distance") or {}).get("text", ""),
                    "steps": steps,
                    "mode": mode,
                    "map_url": build_google_maps_url(formatted, d_lat, d_lng),
                    "route_url": route_url,
                }
        except Exception:
            pass

    origin_geo = await geocode_place(origin)
    dest_geo = await geocode_place(destination)
    map_url = dest_geo.get("map_url") or build_google_maps_url(destination)
    osrm = await _osrm_route(origin_geo, dest_geo, mode)
    if osrm:
        duration_text, distance_text, steps = osrm
    else:
        duration_text = "Abre Google Maps para ver la ruta"
        distance_text = dest_geo.get("formatted_address") or destination
        steps = []

    return {
        "origin": origin,
        "destination": destination,
        "formatted_address": dest_geo.get("formatted_address"),
        "latitude": dest_geo.get("latitude"),
        "longitude": dest_geo.get("longitude"),
        "origin_lat": origin_geo.get("latitude"),
        "origin_lng": origin_geo.get("longitude"),
        "duration_text": duration_text,
        "distance_text": distance_text,
        "steps": steps,
        "mode": mode,
        "map_url": map_url,
        "route_url": route_url,
    }