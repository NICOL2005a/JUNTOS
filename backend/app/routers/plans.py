from fastapi import APIRouter, Body, Depends, HTTPException, Query, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import (
    PlanCreateRequest,
    PlanResponse,
    PlanStatusUpdateRequest,
    PlanVoteRequest,
)
from app.services.recommendation_service import compute_match_percentage

router = APIRouter(tags=["Planes, Votaciones y Recomendaciones"])


def _get_room_member_counts(admin, room_ids: list[str]) -> dict[str, int]:
    if not room_ids:
        return {}
    res = admin.table("room_members").select("room_id").in_("room_id", room_ids).execute()
    counts: dict[str, int] = {}
    for row in res.data or []:
        rid = row.get("room_id")
        if rid:
            counts[rid] = counts.get(rid, 0) + 1
    return counts


def _hydrate_plans(admin, plans: list[dict], user_id: str, tastes: list[str]) -> list[PlanResponse]:
    if not plans:
        return []
    plan_ids = [p["id"] for p in plans]
    try:
        votes_res = admin.table("plan_votes").select("plan_id, user_id, vote").in_("plan_id", plan_ids).execute()
    except Exception:
        votes_res = admin.table("plan_votes").select("plan_id, user_id").in_("plan_id", plan_ids).execute()

    room_ids = list({p["room_id"] for p in plans if p.get("room_id")})
    member_counts = _get_room_member_counts(admin, room_ids)

    yes_counts: dict[str, int] = {}
    no_counts: dict[str, int] = {}
    user_votes: dict[str, str] = {}
    for v in votes_res.data or []:
        pid = v["plan_id"]
        vote_val = v.get("vote") or "yes"
        if vote_val == "no":
            no_counts[pid] = no_counts.get(pid, 0) + 1
        else:
            yes_counts[pid] = yes_counts.get(pid, 0) + 1
        if v["user_id"] == user_id:
            user_votes[pid] = vote_val

    result: list[PlanResponse] = []
    for p in plans:
        pid = p["id"]
        match_pct = p.get("match_percentage")
        if match_pct is None:
            match_pct = compute_match_percentage(
                tastes=tastes,
                category=p.get("category"),
                what_is_there=p.get("description"),
                title=p.get("title"),
            )
        yes_v = yes_counts.get(pid, 0)
        no_v = no_counts.get(pid, 0)
        rid = p.get("room_id")
        members_n = member_counts.get(rid, 2) if rid else 2
        majority_needed = max(1, (members_n // 2) + 1)
        is_accepted = p.get("status") == "scheduled" or (yes_v > no_v and yes_v >= majority_needed)
        u_vote = user_votes.get(pid)
        result.append(
            PlanResponse(
                **{**p, "match_percentage": match_pct},
                votes_count=yes_v,
                yes_votes=yes_v,
                no_votes=no_v,
                user_voted=pid in user_votes,
                user_vote=u_vote if u_vote in ("yes", "no") else None,
                is_accepted=is_accepted,
            )
        )
    return result


@router.get("/plans", response_model=list[PlanResponse])
async def list_plans(
    room_id: str | None = Query(None),
    category: str | None = Query(None),
    q: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    query = admin.table("plans").select("*")
    if room_id:
        query = query.eq("room_id", room_id)
    if category and category.lower() != "todos":
        query = query.eq("category", category)
    if status_filter:
        query = query.eq("status", status_filter)
    res = query.order("created_at", desc=True).limit(80).execute()
    plans = res.data or []
    if q:
        q_low = q.lower()
        plans = [
            p
            for p in plans
            if q_low in (p.get("title") or "").lower()
            or q_low in (p.get("description") or "").lower()
            or q_low in (p.get("place_name") or "").lower()
        ]
    if not room_id:
        seen_keys: set[tuple[str, str]] = set()
        deduped: list[dict] = []
        for p in plans:
            key = (
                (p.get("title") or "").strip().lower(),
                (p.get("place_name") or "").strip().lower(),
            )
            if key in seen_keys:
                continue
            seen_keys.add(key)
            deduped.append(p)
        plans = deduped

    prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
    tastes = (prof.data[0].get("tastes") or []) if prof.data else []
    return _hydrate_plans(admin, plans, current_user.id, tastes)


@router.post("/plans", response_model=PlanResponse, status_code=status.HTTP_201_CREATED)
async def create_plan(
    payload: PlanCreateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    if payload.room_id:
        existing = (
            admin.table("plans")
            .select("*")
            .eq("room_id", payload.room_id)
            .eq("title", payload.title)
            .in_("status", ["proposed", "voting", "scheduled"])
            .limit(1)
            .execute()
        )
        if existing.data:
            prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
            tastes = (prof.data[0].get("tastes") or []) if prof.data else []
            return _hydrate_plans(admin, existing.data, current_user.id, tastes)[0]

    prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
    tastes = (prof.data[0].get("tastes") or []) if prof.data else []
    match_pct = compute_match_percentage(
        tastes=tastes,
        category=payload.category,
        what_is_there=payload.description,
        title=payload.title,
    )
    data = payload.model_dump()
    if data.get("scheduled_at"):
        data["scheduled_at"] = data["scheduled_at"].isoformat()
    res = (
        admin.table("plans")
        .insert({**data, "created_by": current_user.id, "match_percentage": match_pct})
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=400, detail="No se pudo crear el plan.")
    return PlanResponse(**res.data[0], votes_count=0, yes_votes=0, no_votes=0, user_voted=False, user_vote=None, is_accepted=False)


@router.post("/plans/{plan_id}/vote", response_model=PlanResponse)
async def vote_for_plan(
    plan_id: str,
    payload: PlanVoteRequest | None = Body(default=None),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    plan_res = admin.table("plans").select("*").eq("id", plan_id).limit(1).execute()
    if not plan_res.data:
        raise HTTPException(status_code=404, detail="Plan no encontrado.")

    vote_val = payload.vote if payload else "yes"
    try:
        admin.table("plan_votes").upsert(
            {"plan_id": plan_id, "user_id": current_user.id, "vote": vote_val},
            on_conflict="plan_id,user_id",
        ).execute()
    except Exception:
        admin.table("plan_votes").upsert(
            {"plan_id": plan_id, "user_id": current_user.id},
            on_conflict="plan_id,user_id",
        ).execute()

    prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
    tastes = (prof.data[0].get("tastes") or []) if prof.data else []
    hydrated = _hydrate_plans(admin, plan_res.data, current_user.id, tastes)[0]

    if hydrated.status in ("proposed", "voting", "scheduled"):
        new_status = "scheduled" if hydrated.is_accepted else "voting"
        if new_status != hydrated.status:
            admin.table("plans").update({"status": new_status}).eq("id", plan_id).execute()
            hydrated.status = new_status

    return hydrated


@router.patch("/plans/{plan_id}/status", response_model=PlanResponse)
async def update_plan_status(
    plan_id: str,
    payload: PlanStatusUpdateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    res = admin.table("plans").update({"status": payload.status}).eq("id", plan_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Plan no encontrado.")
    prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
    tastes = (prof.data[0].get("tastes") or []) if prof.data else []
    return _hydrate_plans(admin, res.data, current_user.id, tastes)[0]


@router.get("/recommendations", response_model=list[PlanResponse])
async def get_recommendations(
    room_id: str | None = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    tastes: list[str] = []
    if room_id:
        members = admin.table("room_members").select("profiles(tastes)").eq("room_id", room_id).execute()
        for m in members.data or []:
            prof = m.get("profiles") or {}
            tastes.extend(prof.get("tastes") or [])
        tastes = list(dict.fromkeys(tastes))
    else:
        prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
        if prof.data:
            tastes = prof.data[0].get("tastes") or []

    plans_res = admin.table("plans").select("*").order("created_at", desc=True).limit(30).execute()
    hydrated = _hydrate_plans(admin, plans_res.data or [], current_user.id, tastes)
    hydrated.sort(key=lambda item: item.match_percentage or 0, reverse=True)
    return hydrated[:12]
