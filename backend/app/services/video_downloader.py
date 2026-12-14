"""Descarga de videos públicos de TikTok/Instagram con yt-dlp.

Pensado para correr en Railway con pocos recursos:
- Prioriza 480p o menos con audio (menos RAM, tiempo y tokens de Gemini).
- Tope de tamaño (25 MB por defecto) y tope de tiempo total (~20 s).
- Cookies de Instagram opcionales por variable de entorno.

Nunca lanza excepciones hacia afuera: si algo falla regresa ``None`` y deja
un warning en logs para que el flujo siga con el scraping de texto.

La función es síncrona (yt-dlp es bloqueante); desde código async se debe
llamar con ``asyncio.to_thread``.
"""

from __future__ import annotations

import base64
import logging
import mimetypes
import shutil
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

import yt_dlp

from app.core.config import get_settings

logger = logging.getLogger(__name__)

VIDEO_FORMAT = (
    "best[height<=480][ext=mp4]"
    "/bestvideo[height<=480]+bestaudio"
    "/best[ext=mp4]"
    "/best"
)

# Dominios permitidos por plataforma (coincidencia exacta o subdominio).
_PLATFORM_DOMAINS: dict[str, tuple[str, ...]] = {
    "tiktok": ("tiktok.com",),
    "instagram": ("instagram.com",),
}

# Solo se permiten los extractores de estas plataformas (evita que yt-dlp
# use el extractor genérico con URLs arbitrarias).
_ALLOWED_EXTRACTORS = ["tiktok", "vm.tiktok", "instagram"]

_MIME_BY_EXT = {
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
}


class _YtDlpLogger:
    """Manda la salida de yt-dlp a logging en DEBUG.

    Sin esto yt-dlp imprime "ERROR: ..." a stderr aunque esté en quiet, y el
    error ya lo registramos nosotros como warning en ``download_video``.
    """

    def debug(self, msg: str) -> None:
        logger.debug("yt-dlp: %s", msg)

    def info(self, msg: str) -> None:
        logger.debug("yt-dlp: %s", msg)

    def warning(self, msg: str) -> None:
        logger.debug("yt-dlp warning: %s", msg)

    def error(self, msg: str) -> None:
        logger.debug("yt-dlp error: %s", msg)


class _DownloadDeadlineExceeded(Exception):
    """Se lanza desde el progress hook cuando se pasa el tiempo máximo."""


@dataclass
class DownloadedVideo:
    path: Path
    mime_type: str
    size_bytes: int
    platform: str
    temp_dir: Path

    def cleanup(self) -> None:
        """Borra el directorio temporal completo. Es idempotente."""
        shutil.rmtree(self.temp_dir, ignore_errors=True)


def _is_allowed_host(url: str, platform: str) -> bool:
    host = (urlparse(url).hostname or "").lower()
    domains = _PLATFORM_DOMAINS.get(platform, ())
    return any(host == d or host.endswith("." + d) for d in domains)


def _prepare_cookie_file(temp_dir: Path) -> str | None:
    """Copia/decodifica las cookies a un archivo dentro del temp dir.

    yt-dlp reescribe el cookiefile al terminar, por eso nunca se le pasa el
    archivo original (podría ser un secreto de solo lectura).
    """
    settings = get_settings()
    target = temp_dir / "cookies.txt"
    try:
        if settings.ytdlp_cookies_b64:
            target.write_bytes(base64.b64decode(settings.ytdlp_cookies_b64))
            return str(target)
        if settings.ytdlp_cookies_file:
            source = Path(settings.ytdlp_cookies_file)
            if source.is_file():
                shutil.copyfile(source, target)
                return str(target)
            logger.warning("YTDLP_COOKIES_FILE apunta a un archivo que no existe: %s", source)
    except Exception as exc:  # cookies inválidas no deben tumbar la descarga
        logger.warning("No se pudieron preparar las cookies de yt-dlp: %s", exc)
    return None


def _find_video_file(temp_dir: Path) -> Path | None:
    candidates = [
        p
        for p in temp_dir.iterdir()
        if p.is_file()
        and p.name != "cookies.txt"
        and not p.name.endswith((".part", ".ytdl", ".temp"))
        and ".part-" not in p.name
    ]
    if not candidates:
        return None
    return max(candidates, key=lambda p: p.stat().st_size)


def _guess_mime(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in _MIME_BY_EXT:
        return _MIME_BY_EXT[ext]
    guessed, _ = mimetypes.guess_type(path.name)
    return guessed if guessed and guessed.startswith("video/") else "video/mp4"


def download_video(url: str, platform: str) -> DownloadedVideo | None:
    """Descarga un video público. Regresa ``None`` si no se pudo."""
    if platform not in _PLATFORM_DOMAINS:
        return None
    if not _is_allowed_host(url, platform):
        logger.warning("Host no permitido para descarga de %s: %s", platform, url)
        return None

    settings = get_settings()
    max_bytes = int(settings.video_max_filesize_mb * 1024 * 1024)
    timeout_s = float(settings.video_download_timeout_s)
    deadline = time.monotonic() + timeout_s

    temp_dir = Path(tempfile.mkdtemp(prefix="juntos_video_"))

    def _deadline_hook(_status: dict) -> None:
        if time.monotonic() > deadline:
            raise _DownloadDeadlineExceeded(
                f"La descarga superó el límite de {timeout_s:.0f} s"
            )

    ydl_opts: dict = {
        "format": VIDEO_FORMAT,
        "outtmpl": str(temp_dir / "video.%(ext)s"),
        "max_filesize": max_bytes,
        "socket_timeout": timeout_s,
        "retries": 1,
        "fragment_retries": 1,
        "extractor_retries": 0,
        "noplaylist": True,
        "playlist_items": "1",
        "merge_output_format": "mp4",
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": _YtDlpLogger(),
        "cachedir": False,
        "restrictfilenames": True,
        "allowed_extractors": _ALLOWED_EXTRACTORS,
        "progress_hooks": [_deadline_hook],
        "postprocessor_hooks": [_deadline_hook],
    }

    if platform == "instagram":
        cookie_file = _prepare_cookie_file(temp_dir)
        if cookie_file:
            ydl_opts["cookiefile"] = cookie_file

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])

        video_path = _find_video_file(temp_dir)
        if video_path is None:
            # yt-dlp no lanza error cuando se salta un archivo por max_filesize.
            raise RuntimeError(
                "yt-dlp no produjo archivo (posiblemente supera "
                f"{settings.video_max_filesize_mb} MB o no hay formato con video)"
            )

        size = video_path.stat().st_size
        if size > max_bytes:
            raise RuntimeError(f"El video pesa {size / 1_048_576:.1f} MB y supera el límite")
        if size == 0:
            raise RuntimeError("El archivo descargado está vacío")

        return DownloadedVideo(
            path=video_path,
            mime_type=_guess_mime(video_path),
            size_bytes=size,
            platform=platform,
            temp_dir=temp_dir,
        )
    except Exception as exc:
        logger.warning(
            "No se pudo descargar el video de %s (%s): %s",
            platform,
            url,
            exc,
        )
        shutil.rmtree(temp_dir, ignore_errors=True)
        return None
