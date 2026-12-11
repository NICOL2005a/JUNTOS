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
    query = admin.table("calendar_events").select("*")
    if room_id:
        query = query.eq("room_id", room_id)
    res = query.order("start_at", desc=False).execute()
    return [CalendarEventResponse(**row) for row in (res.data or [])]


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
