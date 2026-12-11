from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.routers import (
    assistant,
    auth_profile,
    calendar,
    chat,
    gallery,
    maps,
    plans,
    rooms,
    videos,
)

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="API REST para Juntos ('Citas para to2'): Rooms 2-20 personas, extracción de videos con Gemini, votaciones, calendario, chat y mapas.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Salud"])
async def health_check():
    return {
        "status": "ok",
        "service": settings.app_name,
        "gemini_configured": bool(settings.gemini_api_key),
        "supabase_configured": bool(settings.supabase_url and settings.supabase_anon_key),
        "maps_configured": bool(settings.maps_api_key),
    }


prefix = settings.api_v1_prefix
app.include_router(auth_profile.router, prefix=prefix)
app.include_router(rooms.router, prefix=prefix)
app.include_router(videos.router, prefix=prefix)
app.include_router(plans.router, prefix=prefix)
app.include_router(calendar.router, prefix=prefix)
app.include_router(chat.router, prefix=prefix)
app.include_router(gallery.router, prefix=prefix)
app.include_router(assistant.router, prefix=prefix)
app.include_router(maps.router, prefix=prefix)
