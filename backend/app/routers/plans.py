from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import PlanCreateRequest, PlanResponse
from app.services.recommendation_service import compute_match_percentage

router = APIRouter(tags=["Planes, Votaciones y Recomendaciones"])


def _hydrate_plans(admin, plans: list[dict], user_id: str, tastes: list[str]) -> list[PlanResponse]:
    if not plans:
        return []
    plan_ids = [p["id"] for p in plans]
    votes_res = admin.table("plan_votes").select("plan_id, user_id").in_("plan_id", plan_ids).execute()
    vote_counts: dict[str, int] = {}
    user_voted_ids: set[str] = set()
    for v in votes_res.data or []:
        pid = v["plan_id"]
        vote_counts[pid] = vote_counts.get(pid, 0) + 1
        if v["user_id"] == user_id:
            user_voted_ids.add(pid)

    result: list[PlanResponse] = []
    for p in plans:
        match_pct = p.get("match_percentage")
        if match_pct is None:
            match_pct = compute_match_percentage(
                tastes=tastes,
                category=p.get("category"),
                what_is_there=p.get("description"),
                title=p.get("title"),
            )
        result.append(
            PlanResponse(
                **{**p, "match_percentage": match_pct},
                votes_count=vote_counts.get(p["id"], 0),
                user_voted=p["id"] in user_voted_ids,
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
    res = query.order("created_at", desc=True).limit(50).execute()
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
    prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
    tastes = (prof.data[0].get("tastes") or []) if prof.data else []
    return _hydrate_plans(admin, plans, current_user.id, tastes)


@router.post("/plans", response_model=PlanResponse, status_code=status.HTTP_201_CREATED)
async def create_plan(
    payload: PlanCreateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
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
    return PlanResponse(**res.data[0], votes_count=0, user_voted=False)


@router.post("/plans/{plan_id}/vote", response_model=PlanResponse)
async def vote_for_plan(
    plan_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    plan_res = admin.table("plans").select("*").eq("id", plan_id).limit(1).execute()
    if not plan_res.data:
        raise HTTPException(status_code=404, detail="Plan no encontrado.")

    admin.table("plan_votes").upsert(
        {"plan_id": plan_id, "user_id": current_user.id},
        on_conflict="plan_id,user_id",
    ).execute()

    prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
    tastes = (prof.data[0].get("tastes") or []) if prof.data else []
    return _hydrate_plans(admin, plan_res.data, current_user.id, tastes)[0]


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
