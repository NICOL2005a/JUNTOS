import re
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import MessageCreateRequest, MessageResponse, VideoExtractResponse
from app.services.gemini_service import detect_platform, extract_video_details_with_gemini
from app.services.maps_service import geocode_place

router = APIRouter(prefix="/rooms/{room_id}/messages", tags=["Chat Grupal"])

URL_REGEX = re.compile(r"https?://[^\s]+", re.IGNORECASE)


@router.get("", response_model=list[MessageResponse])
async def list_room_messages(
    room_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    res = (
        admin.table("messages")
        .select("*, profiles(full_name, avatar_url), video_extractions(*)")
        .eq("room_id", room_id)
        .order("created_at", desc=False)
        .limit(100)
        .execute()
    )
    messages: list[MessageResponse] = []
    for row in res.data or []:
        prof = row.get("profiles") or {}
        ext = row.get("video_extractions")
        ext_obj = None
        if ext:
            ext_obj = VideoExtractResponse(
                id=ext["id"],
                source_url=ext["source_url"],
                platform=ext.get("platform", "other"),
                place_name=ext.get("place_name"),
                city_or_zone=ext.get("city_or_zone"),
                location_confidence=ext.get("confidence", "medium"),
                formatted_address=ext.get("formatted_address"),
                latitude=ext.get("latitude"),
                longitude=ext.get("longitude"),
                price_summary=ext.get("price_summary") or "No especificado",
                estimated_price_min=ext.get("estimated_price_min"),
                estimated_price_max=ext.get("estimated_price_max"),
                currency=ext.get("currency", "MXN"),
                category=ext.get("activity_category") or "General",
                what_is_there=ext.get("what_is_there") or "",
                recommended_for=ext.get("recommended_for") or [],
                suggested_title=ext.get("place_name") or "Idea compartida",
                summary=ext.get("summary") or "",
            )
        messages.append(
            MessageResponse(
                id=row["id"],
                room_id=row["room_id"],
                sender_id=row["sender_id"],
                sender_name=prof.get("full_name"),
                sender_avatar=prof.get("avatar_url"),
                content=row["content"],
                shared_url=row.get("shared_url"),
                video_extraction_id=row.get("video_extraction_id"),
                extraction=ext_obj,
                created_at=row.get("created_at"),
            )
        )
    return messages


@router.post("", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def send_room_message(
    room_id: str,
    payload: MessageCreateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    detected_url = payload.shared_url
    if not detected_url:
        match = URL_REGEX.search(payload.content)
        if match:
            detected_url = match.group(0)

    video_extraction_id: str | None = payload.video_extraction_id
    ext_resp: VideoExtractResponse | None = None

    if not video_extraction_id and detected_url and payload.auto_extract_video:
        platform = detect_platform(detected_url)
        extracted, raw_meta = await extract_video_details_with_gemini(detected_url, payload.content)
        geo = {"formatted_address": None, "latitude": None, "longitude": None, "map_url": None}
        if extracted.place_name and extracted.location_confidence in ("high", "medium"):
            geo = await geocode_place(extracted.place_name, extracted.city_or_zone, extracted.address_hint)
        ext_insert = (
            admin.table("video_extractions")
            .insert(
                {
                    "requested_by": current_user.id,
                    "source_url": detected_url,
                    "platform": platform,
                    "place_name": extracted.place_name,
                    "city_or_zone": extracted.city_or_zone,
                    "formatted_address": geo.get("formatted_address"),
                    "latitude": geo.get("latitude"),
                    "longitude": geo.get("longitude"),
                    "price_summary": extracted.price_summary,
                    "estimated_price_min": extracted.estimated_price_min,
                    "estimated_price_max": extracted.estimated_price_max,
                    "currency": extracted.currency,
                    "activity_category": extracted.category,
                    "what_is_there": extracted.what_is_there,
                    "recommended_for": extracted.recommended_for,
                    "summary": extracted.summary,
                    "confidence": extracted.location_confidence,
                    "raw_payload": {"gemini": extracted.model_dump(), "metadata": raw_meta},
                }
            )
            .execute()
        )
        if ext_insert.data:
            video_extraction_id = ext_insert.data[0]["id"]
            ext_resp = VideoExtractResponse(
                id=video_extraction_id,
                source_url=detected_url,
                platform=platform,
                place_name=extracted.place_name,
                city_or_zone=extracted.city_or_zone,
                address_hint=extracted.address_hint,
                location_confidence=extracted.location_confidence,
                formatted_address=geo.get("formatted_address"),
                latitude=geo.get("latitude"),
                longitude=geo.get("longitude"),
                map_url=geo.get("map_url"),
                price_summary=extracted.price_summary,
                estimated_price_min=extracted.estimated_price_min,
                estimated_price_max=extracted.estimated_price_max,
                currency=extracted.currency,
                price_notes=extracted.price_notes,
                category=extracted.category,
                what_is_there=extracted.what_is_there,
                recommended_for=extracted.recommended_for,
                suggested_title=extracted.suggested_title,
                summary=extracted.summary,
                is_restricted_or_ambiguous=extracted.is_restricted_or_ambiguous,
                restriction_reason=extracted.restriction_reason,
            )

    msg_res = (
        admin.table("messages")
        .insert(
            {
                "room_id": room_id,
                "sender_id": current_user.id,
                "content": payload.content,
                "shared_url": detected_url,
                "video_extraction_id": video_extraction_id,
            }
        )
        .execute()
    )
    if not msg_res.data:
        raise HTTPException(status_code=400, detail="No se pudo enviar el mensaje.")
    row = msg_res.data[0]
    return MessageResponse(
        id=row["id"],
        room_id=row["room_id"],
        sender_id=row["sender_id"],
        sender_name=current_user.full_name,
        content=row["content"],
        shared_url=row.get("shared_url"),
        video_extraction_id=video_extraction_id,
        extraction=ext_resp,
        created_at=row.get("created_at"),
    )
