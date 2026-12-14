import secrets
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import (
    RoomCreateRequest,
    RoomJoinRequest,
    RoomMemberResponse,
    RoomResponse,
    RoomUpdateRequest,
)

router = APIRouter(prefix="/rooms", tags=["Rooms"])


def _ensure_profile_exists(admin, user: CurrentUser) -> None:
    admin.table("profiles").upsert(
        {
            "id": user.id,
            "full_name": user.full_name or (user.email.split("@")[0] if user.email else "Usuario"),
        },
        on_conflict="id",
    ).execute()


@router.get("", response_model=list[RoomResponse])
async def list_my_rooms(current_user: CurrentUser = Depends(get_current_user)):
    admin = get_supabase_admin()
    memberships = (
        admin.table("room_members")
        .select("room_id")
        .eq("user_id", current_user.id)
        .execute()
    )
    room_ids = [m["room_id"] for m in (memberships.data or [])]
    if not room_ids:
        return []

    rooms_res = admin.table("rooms").select("*").in_("id", room_ids).order("created_at", desc=True).execute()
    rooms = rooms_res.data or []

    all_members = (
        admin.table("room_members")
        .select("room_id, user_id")
        .in_("room_id", room_ids)
        .execute()
    )
    counts: dict[str, int] = {}
    for row in all_members.data or []:
        rid = row["room_id"]
        counts[rid] = counts.get(rid, 0) + 1

    return [
        RoomResponse(**r, member_count=counts.get(r["id"], 1), max_members=20)
        for r in rooms
    ]


@router.post("", response_model=RoomResponse, status_code=status.HTTP_201_CREATED)
async def create_room(
    payload: RoomCreateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    try:
        _ensure_profile_exists(admin, current_user)
        invite_code = secrets.token_hex(4)

        room_res = (
            admin.table("rooms")
            .insert(
                {
                    "name": payload.name,
                    "description": payload.description,
                    "icon_key": payload.icon_key,
                    "cover_url": payload.cover_url,
                    "invite_code": invite_code,
                    "created_by": current_user.id,
                }
            )
            .execute()
        )
        if not room_res.data:
            raise HTTPException(status_code=400, detail="No se pudo crear la Room.")
        room = room_res.data[0]

        admin.table("room_members").insert(
            {"room_id": room["id"], "user_id": current_user.id, "role": "admin"}
        ).execute()

        return RoomResponse(**room, member_count=1, max_members=20)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"No se pudo crear la Room: {exc}") from exc


@router.post("/join", response_model=RoomResponse)
async def join_room_by_code(
    payload: RoomJoinRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    _ensure_profile_exists(admin, current_user)

    room_res = (
        admin.table("rooms")
        .select("*")
        .eq("invite_code", payload.invite_code.strip().lower())
        .limit(1)
        .execute()
    )
    if not room_res.data:
        raise HTTPException(status_code=404, detail="Código de invitación no encontrado.")
    room = room_res.data[0]

    members_res = (
        admin.table("room_members")
        .select("user_id")
        .eq("room_id", room["id"])
        .execute()
    )
    members = members_res.data or []
    already_member = any(m["user_id"] == current_user.id for m in members)

    if not already_member:
        if len(members) >= 20:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Esta Room ya alcanzó el límite máximo de 20 miembros.",
            )
        admin.table("room_members").insert(
            {"room_id": room["id"], "user_id": current_user.id, "role": "member"}
        ).execute()
        member_count = len(members) + 1
    else:
        member_count = len(members)

    return RoomResponse(**room, member_count=member_count, max_members=20)


@router.get("/{room_id}/members", response_model=list[RoomMemberResponse])
async def list_room_members(
    room_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    res = (
        admin.table("room_members")
        .select("user_id, role, joined_at, profiles(full_name, avatar_url, tastes)")
        .eq("room_id", room_id)
        .execute()
    )
    rows = res.data or []
    if not any(r["user_id"] == current_user.id for r in rows):
        raise HTTPException(status_code=403, detail="No perteneces a esta Room.")

    output: list[RoomMemberResponse] = []
    for r in rows:
        prof = r.get("profiles") or {}
        output.append(
            RoomMemberResponse(
                user_id=r["user_id"],
                role=r["role"],
                full_name=prof.get("full_name"),
                avatar_url=prof.get("avatar_url"),
                tastes=prof.get("tastes") or [],
                joined_at=r.get("joined_at"),
            )
        )
    return output


@router.post("/{room_id}/cover", response_model=RoomResponse)
async def upload_room_cover(
    room_id: str,
    file: UploadFile = File(...),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    content = await file.read()
    ext = (file.filename or "cover.png").split(".")[-1].lower()
    path = f"{room_id}/{uuid.uuid4()}.{ext}"
    admin.storage.from_("room-covers").upload(
        path,
        content,
        {"content-type": file.content_type or "image/png", "upsert": "true"},
    )
    public_url = admin.storage.from_("room-covers").get_public_url(path)
    res = admin.table("rooms").update({"cover_url": public_url}).eq("id", room_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Room no encontrada.")
    members_res = admin.table("room_members").select("user_id").eq("room_id", room_id).execute()
    return RoomResponse(**res.data[0], member_count=len(members_res.data or []), max_members=20)


@router.delete("/{room_id}")
async def delete_or_leave_room(
    room_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    room_res = admin.table("rooms").select("id, created_by").eq("id", room_id).limit(1).execute()
    if not room_res.data:
        raise HTTPException(status_code=404, detail="Room no encontrada.")
    room = room_res.data[0]

    if room.get("created_by") == current_user.id:
        admin.table("rooms").delete().eq("id", room_id).execute()
        return {"deleted": True, "action": "deleted", "room_id": room_id}

    admin.table("room_members").delete().eq("room_id", room_id).eq("user_id", current_user.id).execute()
    return {"deleted": True, "action": "left", "room_id": room_id}

@router.get("/{room_id}", response_model=RoomResponse)
async def get_room_detail(
    room_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    members_res = (
        admin.table("room_members")
        .select("user_id")
        .eq("room_id", room_id)
        .execute()
    )
    members = members_res.data or []
    if not any(m["user_id"] == current_user.id for m in members):
        raise HTTPException(status_code=403, detail="No perteneces a esta Room.")

    room_res = admin.table("rooms").select("*").eq("id", room_id).limit(1).execute()
    if not room_res.data:
        raise HTTPException(status_code=404, detail="Room no encontrada.")
    return RoomResponse(**room_res.data[0], member_count=len(members), max_members=20)


@router.put("/{room_id}", response_model=RoomResponse)
async def update_room(
    room_id: str,
    payload: RoomUpdateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    members_res = (
        admin.table("room_members")
        .select("user_id")
        .eq("room_id", room_id)
        .execute()
    )
    members = members_res.data or []
    if not any(m["user_id"] == current_user.id for m in members):
        raise HTTPException(status_code=403, detail="No perteneces a esta Room.")

    updates = payload.model_dump(exclude_none=True)
    if not updates:
        return await get_room_detail(room_id, current_user)

    res = admin.table("rooms").update(updates).eq("id", room_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Room no encontrada.")
    return RoomResponse(**res.data[0], member_count=len(members), max_members=20)