from fastapi import APIRouter, Depends

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import (
    AssistantSuggestRequest,
    AssistantSuggestResponse,
    VideoExtractRequest,
)
from app.routers.videos import extract_video
from app.services.gemini_service import generate_assistant_suggestions

router = APIRouter(prefix="/assistant", tags=["Asistente IA"])


@router.post("/suggest", response_model=AssistantSuggestResponse)
async def suggest_plans(
    payload: AssistantSuggestRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    tastes: list[str] = []
    member_count = 2
    try:
        admin = get_supabase_admin()
        if payload.room_id:
            members = (
                admin.table("room_members")
                .select("profiles(tastes)")
                .eq("room_id", payload.room_id)
                .execute()
            )
            rows = members.data or []
            member_count = max(2, len(rows))
            for m in rows:
                prof = m.get("profiles") or {}
                tastes.extend(prof.get("tastes") or [])
            tastes = list(dict.fromkeys(tastes))
        else:
            prof = admin.table("profiles").select("tastes").eq("id", current_user.id).limit(1).execute()
            if prof.data:
                tastes = prof.data[0].get("tastes") or []
    except Exception:
        pass

    extracted_video = None
    if payload.video_url:
        extracted_video = await extract_video(
            VideoExtractRequest(
                source_url=payload.video_url,
                user_context=payload.prompt,
                room_id=payload.room_id,
                save_extraction=True,
            ),
            current_user=current_user,
        )

    ai_resp = await generate_assistant_suggestions(
        prompt=payload.prompt,
        tastes=tastes,
        member_count=member_count,
    )
    ai_resp.extracted_video = extracted_video
    return ai_resp
