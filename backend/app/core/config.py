from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Juntos - Citas para to2 API"
    api_v1_prefix: str = "/api/v1"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    # Segundos máximos esperando a que Gemini procese el video subido (estado ACTIVE).
    gemini_file_active_timeout_s: float = 60.0
    maps_api_key: str = ""
    # Descarga de videos de TikTok/Instagram con yt-dlp.
    video_max_filesize_mb: float = 25.0
    video_download_timeout_s: float = 20.0
    # Cookies opcionales de Instagram (formato Netscape). Usa una u otra.
    ytdlp_cookies_file: str = ""
    ytdlp_cookies_b64: str = ""
    cors_origins: str = "http://localhost:3000"
    port: int = 8000

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        return origins or ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()