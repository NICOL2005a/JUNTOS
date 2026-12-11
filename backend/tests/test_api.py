import pytest
from fastapi.testclient import TestClient

from app.core.auth import CurrentUser, get_current_user
from app.main import app
from app.schemas.models import GeminiVideoExtractionPayload
from app.services.gemini_service import detect_platform
from app.services.recommendation_service import compute_match_percentage


def _override_user():
    return CurrentUser(id="user-123", email="claudia@juntos.app", full_name="Claudia")


app.dependency_overrides[get_current_user] = _override_user
client = TestClient(app)


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "Juntos" in data["service"]


def test_detect_platform():
    assert detect_platform("https://www.tiktok.com/@user/video/123") == "tiktok"
    assert detect_platform("https://www.instagram.com/reel/abc") == "instagram"
    assert detect_platform("https://youtu.be/xyz") == "youtube"
    assert detect_platform("https://example.com/clip") == "other"


def test_recommendation_scoring():
    high = compute_match_percentage(
        tastes=["Comida", "Música"],
        category="Comida",
        what_is_there="Tacos artesanales y música en vivo",
        title="Noche de tacos y jazz",
    )
    low = compute_match_percentage(
        tastes=["Deportes"],
        category="Cultura",
        what_is_there="Museo silencioso de pintura clásica",
        title="Galería",
    )
    assert high > low
    assert 52 <= high <= 99


def test_gemini_payload_validation_and_ambiguous_case():
    payload = GeminiVideoExtractionPayload(
        place_name=None,
        city_or_zone=None,
        address_hint=None,
        location_confidence="none",
        price_summary="No se especifica precio",
        category="General",
        what_is_there="Video privado sin texto suficiente.",
        recommended_for=["amigos"],
        suggested_title="Idea por confirmar",
        summary="El usuario debe completar el lugar manualmente.",
        is_restricted_or_ambiguous=True,
        restriction_reason="El enlace es privado o no expone detalles públicos.",
    )
    assert payload.is_restricted_or_ambiguous is True
    assert payload.location_confidence == "none"


def test_maps_eta_fallback():
    resp = client.post(
        "/api/v1/maps/eta",
        json={
            "origin": "Ciudad Nezahualcóyotl",
            "destination": "Cinépolis Plaza Jardín",
            "mode": "driving",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "route_url" in data
    assert "google.com/maps/dir" in data["route_url"]
