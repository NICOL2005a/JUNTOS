import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.schemas.models import GalleryPhotoCreateRequest, GalleryPhotoResponse

router = APIRouter(prefix="/rooms/{room_id}/photos", tags=["Galería de Recuerdos"])


@router.get("", response_model=list[GalleryPhotoResponse])
async def list_gallery_photos(
    room_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    res = (
        admin.table("gallery_photos")
        .select("*")
        .eq("room_id", room_id)
        .order("created_at", desc=True)
        .execute()
    )
    return [GalleryPhotoResponse(**row) for row in (res.data or [])]


@router.post("", response_model=GalleryPhotoResponse, status_code=status.HTTP_201_CREATED)
async def add_gallery_photo(
    room_id: str,
    payload: GalleryPhotoCreateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    res = (
        admin.table("gallery_photos")
        .insert(
            {
                "room_id": room_id,
                "plan_id": payload.plan_id,
                "uploaded_by": current_user.id,
                "image_url": payload.image_url,
                "caption": payload.caption,
            }
        )
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=400, detail="No se pudo guardar la foto.")
    return GalleryPhotoResponse(**res.data[0])


@router.post("/upload", response_model=GalleryPhotoResponse, status_code=status.HTTP_201_CREATED)
async def upload_gallery_photo(
    room_id: str,
    file: UploadFile = File(...),
    caption: str = Form(""),
    plan_id: str | None = Form(None),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    content = await file.read()
    ext = (file.filename or "photo.jpg").split(".")[-1].lower()
    path = f"{room_id}/{uuid.uuid4()}.{ext}"
    admin.storage.from_("gallery-photos").upload(
        path,
        content,
        {"content-type": file.content_type or "image/jpeg", "upsert": "true"},
    )
    public_url = admin.storage.from_("gallery-photos").get_public_url(path)
    res = (
        admin.table("gallery_photos")
        .insert(
            {
                "room_id": room_id,
                "plan_id": plan_id,
                "uploaded_by": current_user.id,
                "image_url": public_url,
                "caption": caption,
            }
        )
        .execute()
    )
    return GalleryPhotoResponse(**res.data[0])
