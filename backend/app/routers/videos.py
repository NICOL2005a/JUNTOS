from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import (
    ExtractionToPlanRequest,
    ManualVideoOverrideRequest,
    PlanResponse,
    VideoExtractRequest,
    VideoExtractResponse,
)
from app.services.gemini_service import detect_platform, extract_video_details_with_gemini
from app.services.maps_service import build_google_maps_url, geocode_place
from app.services.recommendation_service import compute_match_percentage

router = APIRouter(prefix="/videos", tags=["Extracción de Video con Gemini"])


async def _get_tastes_for_context(user_id: str, room_id: str | None) -> list[str]:
    try:
        admin = get_supabase_admin()
        if room_id:
            members = (
                admin.table("room_members")
                .select("profiles(tastes)")
                .eq("room_id", room_id)
                .execute()
            )
            tastes: list[str] = []
            for m in members.data or []:
                prof = m.get("profiles") or {}
                tastes.extend(prof.get("tastes") or [])
            return list(dict.fromkeys(tastes))
        prof = admin.table("profiles").select("tastes").eq("id", user_id).limit(1).execute()
        if prof.data:
            return prof.data[0].get("tastes") or []
    except Exception:
        pass
    return []


@router.post("/extract", response_model=VideoExtractResponse)
async def extract_video(
    payload: VideoExtractRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    source_url = str(payload.source_url)
    platform = detect_platform(source_url)
    extracted, raw_meta = await extract_video_details_with_gemini(
        source_url=source_url,
        user_context=payload.user_context,
    )

    geo = {"formatted_address": None, "latitude": None, "longitude": None, "map_url": None}
    if extracted.place_name and extracted.location_confidence in ("high", "medium"):
        geo = await geocode_place(
            extracted.place_name,
            extracted.city_or_zone,
            extracted.address_hint,
        )

    tastes = await _get_tastes_for_context(current_user.id, payload.room_id)
    match_pct = compute_match_percentage(
        tastes=tastes,
        category=extracted.category,
        what_is_there=extracted.what_is_there,
        summary=extracted.summary,
        title=extracted.suggested_title,
    )

    extraction_id: str | None = None
    if payload.save_extraction:
        try:
            admin = get_supabase_admin()
            inserted = (
                admin.table("video_extractions")
                .insert(
                    {
                        "requested_by": current_user.id,
                        "source_url": source_url,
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
                        "raw_payload": {
                            "gemini": extracted.model_dump(),
                            "metadata": raw_meta,
                        },
                    }
                )
                .execute()
            )
            if inserted.data:
                extraction_id = inserted.data[0]["id"]
        except Exception:
            pass

    return VideoExtractResponse(
        id=extraction_id,
        source_url=source_url,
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
        match_percentage=match_pct,
    )


@router.patch("/extractions/{extraction_id}", response_model=VideoExtractResponse)
async def override_extraction_manually(
    extraction_id: str,
    payload: ManualVideoOverrideRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    updates = payload.model_dump(exclude_none=True)
    geo: dict = {}
    if updates.get("place_name") or updates.get("city_or_zone"):
        geo = await geocode_place(updates.get("place_name"), updates.get("city_or_zone"))
        if geo.get("latitude") is not None:
            updates["latitude"] = geo["latitude"]
            updates["longitude"] = geo["longitude"]
        if not updates.get("formatted_address") and geo.get("formatted_address"):
            updates["formatted_address"] = geo["formatted_address"]
        updates["confidence"] = "high"

    res = (
        admin.table("video_extractions")
        .update(updates)
        .eq("id", extraction_id)
        .eq("requested_by", current_user.id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Extracción no encontrada.")
    row = res.data[0]
    raw_gemini = (row.get("raw_payload") or {}).get("gemini") or {}

    map_url = geo.get("map_url")
    if not map_url:
        map_query = row.get("formatted_address") or row.get("place_name") or row.get("city_or_zone")
        if row.get("latitude") is not None and row.get("longitude") is not None:
            map_url = build_google_maps_url(map_query or "", row["latitude"], row["longitude"])
        elif map_query:
            map_url = build_google_maps_url(map_query)

    return VideoExtractResponse(
        id=row["id"],
        source_url=row["source_url"],
        platform=row["platform"],
        place_name=row.get("place_name"),
        city_or_zone=row.get("city_or_zone"),
        location_confidence=row.get("confidence", "medium"),
        formatted_address=row.get("formatted_address"),
        latitude=row.get("latitude"),
        longitude=row.get("longitude"),
        map_url=map_url,
        price_summary=row.get("price_summary") or "No especificado",
        estimated_price_min=row.get("estimated_price_min"),
        estimated_price_max=row.get("estimated_price_max"),
        currency=row.get("currency", "MXN"),
        category=row.get("activity_category") or "General",
        what_is_there=row.get("what_is_there") or "",
        recommended_for=row.get("recommended_for") or [],
        suggested_title=row.get("place_name") or "Plan editado",
        summary=row.get("summary") or "",
        restriction_reason=raw_gemini.get("restriction_reason"),
    )


@router.post("/extractions/{extraction_id}/to-plan", response_model=PlanResponse, status_code=status.HTTP_201_CREATED)
async def convert_extraction_to_plan(
    extraction_id: str,
    payload: ExtractionToPlanRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    ext_res = admin.table("video_extractions").select("*").eq("id", extraction_id).limit(1).execute()
    if not ext_res.data:
        raise HTTPException(status_code=404, detail="Extracción no encontrada.")
    ext = ext_res.data[0]
    if payload.room_id:
        existing = (
            admin.table("plans")
            .select("*")
            .eq("room_id", payload.room_id)
            .eq("video_extraction_id", extraction_id)
            .in_("status", ["proposed", "voting", "scheduled"])
            .limit(1)
            .execute()
        )
        if existing.data:
            return PlanResponse(**existing.data[0], votes_count=0, user_voted=False)
    tastes = await _get_tastes_for_context(current_user.id, payload.room_id)
    match_pct = compute_match_percentage(
        tastes=tastes,
        category=ext.get("activity_category"),
        what_is_there=ext.get("what_is_there"),
        summary=ext.get("summary"),
        title=ext.get("place_name"),
    )
    raw_gemini = (ext.get("raw_payload") or {}).get("gemini") or {}
    title = raw_gemini.get("suggested_title") or ext.get("place_name") or "Plan desde video"
    plan_res = (
        admin.table("plans")
        .insert(
            {
                "room_id": payload.room_id,
                "created_by": current_user.id,
                "video_extraction_id": extraction_id,
                "title": title,
                "description": ext.get("what_is_there") or ext.get("summary") or "",
                "category": ext.get("activity_category") or "General",
                "place_name": ext.get("place_name"),
                "address": ext.get("formatted_address") or ext.get("city_or_zone"),
                "latitude": ext.get("latitude"),
                "longitude": ext.get("longitude"),
                "price_summary": ext.get("price_summary"),
                "estimated_price_min": ext.get("estimated_price_min"),
                "estimated_price_max": ext.get("estimated_price_max"),
                "currency": ext.get("currency") or "MXN",
                "match_percentage": match_pct,
                "status": payload.status,
                "target_votes": payload.target_votes,
                "scheduled_at": payload.scheduled_at.isoformat() if payload.scheduled_at else None,
            }
        )
        .execute()
    )
    return PlanResponse(**plan_res.data[0], votes_count=0, user_voted=False)
