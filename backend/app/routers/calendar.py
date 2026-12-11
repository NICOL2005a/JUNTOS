from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import CalendarEventCreateRequest, CalendarEventResponse

router = APIRouter(prefix="/calendar", tags=["Calendario Compartido"])


@router.get("", response_model=list[CalendarEventResponse])
async def list_calendar_events(
    room_id: str | None = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    if room_id:
        res = (
            admin.table("calendar_events")
            .select("*")
            .eq("room_id", room_id)
            .order("start_at", desc=False)
            .execute()
        )
        return [CalendarEventResponse(**row) for row in (res.data or [])]

    memberships = (
        admin.table("room_members")
        .select("room_id")
        .eq("user_id", current_user.id)
        .execute()
    )
    room_ids = [m["room_id"] for m in (memberships.data or [])]

    own_res = (
        admin.table("calendar_events")
        .select("*")
        .eq("created_by", current_user.id)
        .order("start_at", desc=False)
        .execute()
    )
    rows_by_id = {r["id"]: r for r in (own_res.data or [])}

    if room_ids:
        room_res = (
            admin.table("calendar_events")
            .select("*")
            .in_("room_id", room_ids)
            .order("start_at", desc=False)
            .execute()
        )
        for r in room_res.data or []:
            rows_by_id[r["id"]] = r

    events = sorted(rows_by_id.values(), key=lambda x: x["start_at"])
    return [CalendarEventResponse(**row) for row in events]


@router.post("", response_model=CalendarEventResponse, status_code=status.HTTP_201_CREATED)
async def create_calendar_event(
    payload: CalendarEventCreateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    data = payload.model_dump()
    data["start_at"] = payload.start_at.isoformat()
    if payload.end_at:
        data["end_at"] = payload.end_at.isoformat()
    res = (
        admin.table("calendar_events")
        .insert({**data, "created_by": current_user.id})
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=400, detail="No se pudo agendar el evento.")
    return CalendarEventResponse(**res.data[0])


@router.delete("/{event_id}")
async def delete_calendar_event(
    event_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    ev_res = (
        admin.table("calendar_events")
        .select("id, created_by")
        .eq("id", event_id)
        .limit(1)
        .execute()
    )
    if not ev_res.data:
        raise HTTPException(status_code=404, detail="Evento no encontrado.")
    if ev_res.data[0].get("created_by") != current_user.id:
        raise HTTPException(status_code=403, detail="Solo quien creó el evento puede eliminarlo.")

    admin.table("calendar_events").delete().eq("id", event_id).execute()
    return {"deleted": True, "event_id": event_id}