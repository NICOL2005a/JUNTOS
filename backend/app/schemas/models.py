from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, HttpUrl


LocationConfidence = Literal["high", "medium", "low", "none"]
PlanStatus = Literal["catalog", "proposed", "voting", "scheduled", "completed"]
RecommendedGroup = Literal["pareja", "amigos", "familia"]


# ---------- Auth & Profile ----------
class SignUpRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str
    password: str = Field(..., min_length=6)


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(None, min_length=1, max_length=100)
    bio: str | None = Field(None, max_length=500)
    avatar_url: str | None = None
    tastes: list[str] | None = None


class ProfileResponse(BaseModel):
    id: str
    full_name: str
    bio: str = ""
    avatar_url: str | None = None
    tastes: list[str] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


# ---------- Rooms ----------
class RoomCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field("", max_length=300)
    icon_key: str = Field("sparkles", max_length=40)
    cover_url: str | None = None


class RoomUpdateRequest(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=80)
    description: str | None = Field(None, max_length=300)
    icon_key: str | None = Field(None, max_length=40)


class RoomJoinRequest(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=16)


class RoomMemberResponse(BaseModel):
    user_id: str
    role: Literal["admin", "member"]
    full_name: str | None = None
    avatar_url: str | None = None
    tastes: list[str] = Field(default_factory=list)
    joined_at: datetime | None = None


class RoomResponse(BaseModel):
    id: str
    name: str
    description: str = ""
    icon_key: str = "sparkles"
    cover_url: str | None = None
    invite_code: str
    created_by: str
    member_count: int = 1
    max_members: int = 20
    created_at: datetime | None = None


# ---------- Gemini Video Extraction ----------
class GeminiVideoExtractionPayload(BaseModel):
    """Esquema estructurado devuelto por Gemini y validado con Pydantic v2."""

    place_name: str | None = Field(
        None,
        description="Nombre del lugar o establecimiento mencionado en el video; null si no se identifica.",
    )
    city_or_zone: str | None = Field(
        None,
        description="Ciudad, alcaldía, municipio, colonia o zona geográfica identificada.",
    )
    address_hint: str | None = Field(
        None,
        description="Pista o referencia de dirección mencionada en el video o descripción.",
    )
    location_confidence: LocationConfidence = Field(
        "none",
        description="Nivel de certeza sobre la ubicación: high, medium, low o none.",
    )
    price_summary: str = Field(
        ...,
        description="Resumen legible del costo (ej. '$250 - $400 MXN por persona' o 'No se especifica precio').",
    )
    estimated_price_min: float | None = Field(None, ge=0)
    estimated_price_max: float | None = Field(None, ge=0)
    currency: str = Field("MXN", max_length=10)
    price_notes: str | None = Field(
        None,
        description="Aclaraciones sobre qué incluye el precio, promociones o si el costo no fue especificado.",
    )
    category: str = Field(
        "General",
        description="Categoría principal (Comida, Cultura, Deportes, Cine, Naturaleza, Café, Vida Nocturna, Entretenimiento).",
    )
    what_is_there: str = Field(
        ...,
        description="Qué hay en el lugar: actividades, comida, ambiente y atractivos principales.",
    )
    recommended_for: list[RecommendedGroup] = Field(
        default_factory=lambda: ["amigos"],
        description="Público recomendado: pareja, amigos, familia.",
    )
    suggested_title: str = Field(..., description="Título atractivo y breve para el plan.")
    summary: str = Field(..., description="Resumen claro de la experiencia mostrada.")
    is_restricted_or_ambiguous: bool = Field(
        False,
        description="True si el enlace es privado, bloqueado o carece de detalles verificables de lugar/precio.",
    )
    restriction_reason: str | None = Field(
        None,
        description="Explicación clara para que el usuario complete manualmente si el video es privado o ambiguo.",
    )


class VideoExtractRequest(BaseModel):
    source_url: HttpUrl
    user_context: str | None = Field(
        None,
        max_length=2000,
        description="Texto opcional, caption, descripción o transcripción pegada por el usuario.",
    )
    room_id: str | None = None
    save_extraction: bool = True


class ManualVideoOverrideRequest(BaseModel):
    place_name: str | None = None
    city_or_zone: str | None = None
    formatted_address: str | None = None
    price_summary: str | None = None
    estimated_price_min: float | None = Field(None, ge=0)
    estimated_price_max: float | None = Field(None, ge=0)
    currency: str | None = None
    activity_category: str | None = None
    what_is_there: str | None = None


class VideoExtractResponse(BaseModel):
    id: str | None = None
    source_url: str
    platform: str
    place_name: str | None = None
    city_or_zone: str | None = None
    address_hint: str | None = None
    location_confidence: LocationConfidence = "none"
    formatted_address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    map_url: str | None = None
    price_summary: str
    estimated_price_min: float | None = None
    estimated_price_max: float | None = None
    currency: str = "MXN"
    price_notes: str | None = None
    category: str
    what_is_there: str
    recommended_for: list[str] = Field(default_factory=list)
    suggested_title: str
    summary: str
    is_restricted_or_ambiguous: bool = False
    restriction_reason: str | None = None
    match_percentage: int | None = None


class ExtractionToPlanRequest(BaseModel):
    room_id: str | None = None
    status: PlanStatus = "proposed"
    target_votes: int = Field(5, ge=2, le=20)
    scheduled_at: datetime | None = None


# ---------- Plans & Voting ----------
class PlanCreateRequest(BaseModel):
    room_id: str | None = None
    video_extraction_id: str | None = None
    title: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    category: str = "General"
    place_name: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    price_summary: str | None = None
    estimated_price_min: float | None = None
    estimated_price_max: float | None = None
    currency: str = "MXN"
    image_url: str | None = None
    status: PlanStatus = "proposed"
    target_votes: int = Field(5, ge=2, le=20)
    scheduled_at: datetime | None = None


class PlanResponse(BaseModel):
    id: str
    room_id: str | None = None
    created_by: str | None = None
    video_extraction_id: str | None = None
    title: str
    description: str = ""
    category: str = "General"
    place_name: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    price_summary: str | None = None
    estimated_price_min: float | None = None
    estimated_price_max: float | None = None
    currency: str = "MXN"
    image_url: str | None = None
    match_percentage: int | None = None
    status: PlanStatus = "proposed"
    target_votes: int = 5
    votes_count: int = 0
    yes_votes: int = 0
    no_votes: int = 0
    user_voted: bool = False
    user_vote: Literal["yes", "no"] | None = None
    is_accepted: bool = False
    scheduled_at: datetime | None = None
    created_at: datetime | None = None


class PlanVoteRequest(BaseModel):
    vote: Literal["yes", "no"] = "yes"


class PlanStatusUpdateRequest(BaseModel):
    status: PlanStatus


# ---------- Chat ----------
class MessageCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)
    shared_url: str | None = None
    video_extraction_id: str | None = None
    auto_extract_video: bool = True


class MessageResponse(BaseModel):
    id: str
    room_id: str
    sender_id: str
    sender_name: str | None = None
    sender_avatar: str | None = None
    content: str
    shared_url: str | None = None
    video_extraction_id: str | None = None
    extraction: VideoExtractResponse | None = None
    created_at: datetime | None = None


# ---------- Gallery ----------
class GalleryPhotoCreateRequest(BaseModel):
    image_url: str
    caption: str = ""
    plan_id: str | None = None


class GalleryPhotoResponse(BaseModel):
    id: str
    room_id: str
    plan_id: str | None = None
    uploaded_by: str
    image_url: str
    caption: str = ""
    created_at: datetime | None = None


# ---------- Calendar ----------
class CalendarEventCreateRequest(BaseModel):
    room_id: str | None = None
    plan_id: str | None = None
    title: str = Field(..., min_length=1, max_length=120)
    location_name: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    start_at: datetime
    end_at: datetime | None = None


class CalendarEventResponse(BaseModel):
    id: str
    room_id: str | None = None
    plan_id: str | None = None
    created_by: str
    title: str
    location_name: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    start_at: datetime
    end_at: datetime | None = None
    created_at: datetime | None = None


# ---------- AI Assistant ----------
class AssistantSuggestRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=2000)
    room_id: str | None = None
    video_url: str | None = None


class AssistantSuggestionItem(BaseModel):
    title: str
    category: str
    place_name: str
    price_summary: str
    what_is_there: str
    match_percentage: int = Field(..., ge=0, le=100)
    recommended_for: list[str] = Field(default_factory=list)
    reason: str


class AssistantSuggestResponse(BaseModel):
    reply: str
    suggestions: list[AssistantSuggestionItem] = Field(default_factory=list)
    extracted_video: VideoExtractResponse | None = None


# ---------- Maps / ETA ----------
class MapEtaRequest(BaseModel):
    origin: str = Field(..., description="Dirección o coordenadas 'lat,lng' de origen.")
    destination: str = Field(..., description="Dirección, nombre del lugar o 'lat,lng' de destino.")
    mode: Literal["driving", "walking", "transit"] = "driving"


class MapEtaResponse(BaseModel):
    origin: str
    destination: str
    formatted_address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    duration_text: str
    distance_text: str
    map_url: str
    origin_lat: float | None = None
    origin_lng: float | None = None
    steps: list[str] = Field(default_factory=list)
    mode: str = "driving"
    route_url: str
