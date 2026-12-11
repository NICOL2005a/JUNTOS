import uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://juntos-production-f26411d3.up.railway.app")
  .trim()
  .replace(/^["']|["']$/g, "")
  .replace(/\/+$/, "");
from app.core.auth import CurrentUser, get_current_user
from app.core.supabase_client import get_supabase_admin, get_supabase_anon
from app.schemas.models import LoginRequest, ProfileResponse, ProfileUpdateRequest, SignUpRequest

router = APIRouter(tags=["Auth & Perfil"])


@router.post("/auth/signup", status_code=status.HTTP_201_CREATED)
async def signup(payload: SignUpRequest):
    supabase = get_supabase_anon()
    admin = get_supabase_admin()
    try:
        res = supabase.auth.sign_up(
            {
                "email": payload.email,
                "password": payload.password,
                "options": {"data": {"full_name": payload.full_name}},
            }
        )
        user = getattr(res, "user", None)
        session = getattr(res, "session", None)
        if not user:
            raise HTTPException(status_code=400, detail="No se pudo crear el usuario.")

        admin.table("profiles").upsert(
            {
                "id": str(user.id),
         if (res.access_token) {
        window.localStorage.setItem("juntos_access_token", res.access_token);
        router.push("/profile");
      } else {
        setError("¡Cuenta creada! Revisa tu correo para confirmarla y luego inicia sesión.");
      }
        ).execute()

        return {
            "user_id": str(user.id),
            "email": user.email,
            "access_token": getattr(session, "access_token", None),
            "refresh_token": getattr(session, "refresh_token", None),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Error al registrar cuenta: {exc}") from exc


@router.post("/auth/login")
async def login(payload: LoginRequest):
    supabase = get_supabase_anon()
    try:
        res = supabase.auth.sign_in_with_password(
            {"email": payload.email, "password": payload.password}
        )
        session = getattr(res, "session", None)
        user = getattr(res, "user", None)
        if not session or not user:
            raise HTTPException(status_code=401, detail="Credenciales incorrectas.")
        return {
            "user_id": str(user.id),
            "email": user.email,
            "access_token": session.access_token,
            "refresh_token": session.refresh_token,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Error al iniciar sesión: {exc}") from exc


@router.get("/profile", response_model=ProfileResponse)
async def get_my_profile(current_user: CurrentUser = Depends(get_current_user)):
    admin = get_supabase_admin()
    res = admin.table("profiles").select("*").eq("id", current_user.id).limit(1).execute()
    rows = res.data or []
    if rows:
        return ProfileResponse(**rows[0])

    # Auto-crea el perfil si el usuario entró vía OAuth (Google/Apple)
    default_profile = {
        "id": current_user.id,
        "full_name": current_user.full_name or (current_user.email.split("@")[0] if current_user.email else "Usuario"),
        "bio": "",
        "tastes": [],
    }
    created = admin.table("profiles").upsert(default_profile).execute()
    return ProfileResponse(**created.data[0])


@router.put("/profile", response_model=ProfileResponse)
async def update_my_profile(
    payload: ProfileUpdateRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        return await get_my_profile(current_user)

    res = (
        admin.table("profiles")
        .upsert({"id": current_user.id, **updates}, on_conflict="id")
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=400, detail="No se pudo actualizar el perfil.")
    return ProfileResponse(**res.data[0])


@router.post("/profile/avatar", response_model=ProfileResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: CurrentUser = Depends(get_current_user),
):
    admin = get_supabase_admin()
    content = await file.read()
    ext = (file.filename or "avatar.png").split(".")[-1].lower()
    path = f"{current_user.id}/{uuid.uuid4()}.{ext}"
    admin.storage.from_("avatars").upload(
        path,
        content,
        {"content-type": file.content_type or "image/png", "upsert": "true"},
    )
    public_url = admin.storage.from_("avatars").get_public_url(path)
    res = (
        admin.table("profiles")
        .upsert({"id": current_user.id, "avatar_url": public_url}, on_conflict="id")
        .execute()
    )
    return ProfileResponse(**res.data[0])
