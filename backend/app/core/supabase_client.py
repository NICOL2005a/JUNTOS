from functools import lru_cache
from fastapi import HTTPException, status
from supabase import Client, create_client

from app.core.config import get_settings


@lru_cache
def get_supabase_admin() -> Client:
    settings = get_settings()
    key = settings.supabase_service_role_key or settings.supabase_anon_key
    if not settings.supabase_url or not key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase no está configurado (faltan SUPABASE_URL o llaves de acceso).",
        )
    return create_client(settings.supabase_url, key)


def get_supabase_anon() -> Client:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase no está configurado (faltan SUPABASE_URL o SUPABASE_ANON_KEY).",
        )
    return create_client(settings.supabase_url, settings.supabase_anon_key)
