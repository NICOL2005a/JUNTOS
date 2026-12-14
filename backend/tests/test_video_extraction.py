"""Tests del flujo de extracción con video real (todo mockeado, sin red)."""

import asyncio
import base64
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from google.genai import types

from app.core import config
from app.core.auth import CurrentUser, get_current_user
from app.main import app
from app.services import gemini_service, video_downloader
from app.services.video_downloader import DownloadedVideo

REAL_FETCH_METADATA = gemini_service.fetch_public_link_metadata

TIKTOK_URL = "https://www.tiktok.com/@foodie/video/7300000000000000000?is_from_webapp=1&lang=es"
IG_URL = "https://www.instagram.com/reel/ABC123/"

GOOD_JSON = {
    "place_name": "Taquería El Güero",
    "city_or_zone": "Roma Norte, CDMX",
    "address_hint": None,
    "location_confidence": "high",
    "price_summary": "$25 MXN por taco",
    "estimated_price_min": 25,
    "estimated_price_max": 120,
    "currency": "MXN",
    "price_notes": None,
    "category": "Comida",
    "what_is_there": "Tacos al pastor",
    "recommended_for": ["amigos"],
    "suggested_title": "Tacos en la Roma",
    "summary": "Taquería popular",
    "is_restricted_or_ambiguous": False,
    "restriction_reason": None,
}


@pytest.fixture(autouse=True)
def _settings(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key")
    monkeypatch.setenv("GEMINI_FILE_ACTIVE_TIMEOUT_S", "5")
    monkeypatch.delenv("YTDLP_COOKIES_FILE", raising=False)
    monkeypatch.delenv("YTDLP_COOKIES_B64", raising=False)
    config.get_settings.cache_clear()
    yield
    config.get_settings.cache_clear()


@pytest.fixture(autouse=True)
def _no_network_metadata(monkeypatch):
    async def fake_meta(url, platform):
        return {"oembed_title": "Los mejores tacos #cdmx", "author_name": "foodie",
                "page_title": None, "meta_description": None, "accessible": True}
    monkeypatch.setattr(gemini_service, "fetch_public_link_metadata", fake_meta)


@pytest.fixture(autouse=True)
def _fast_sleep(monkeypatch):
    real_sleep = asyncio.sleep

    async def no_wait(_delay, *a, **k):
        await real_sleep(0)
    monkeypatch.setattr(gemini_service.asyncio, "sleep", no_wait)


class FakeFiles:
    def __init__(self, states, fail_upload=False):
        self.states = list(states)
        self.fail_upload = fail_upload
        self.uploaded_paths = []
        self.deleted = []
        self.get_calls = 0

    def _file(self, state):
        return types.File(name="files/abc", uri="https://gemini/files/abc",
                          mime_type="video/mp4", state=state)

    async def upload(self, *, file, config=None):
        if self.fail_upload:
            raise RuntimeError("upload boom")
        self.uploaded_paths.append(file)
        assert Path(file).exists(), "el archivo local debe existir al subirlo"
        return self._file(self.states.pop(0))

    async def get(self, *, name):
        self.get_calls += 1
        return self._file(self.states.pop(0))

    async def delete(self, *, name):
        self.deleted.append(name)


class FakeModels:
    def __init__(self, fail=False):
        self.fail = fail
        self.calls = []

    async def generate_content(self, *, model, contents, config):
        self.calls.append(contents)
        if self.fail:
            raise RuntimeError("gemini boom")
        return SimpleNamespace(
            parsed=gemini_service.GeminiVideoExtractionPayload(**GOOD_JSON), text=None
        )


def install_fake_client(monkeypatch, files, models):
    closed = []

    async def aclose():
        closed.append(True)

    aio = SimpleNamespace(files=files, models=models, aclose=aclose)
    monkeypatch.setattr(gemini_service.genai, "Client", lambda api_key: SimpleNamespace(aio=aio))
    return closed


def fake_download_factory(tmp_path, holder):
    def fake_download(url, platform):
        d = tmp_path / "dl"
        d.mkdir()
        f = d / "video.mp4"
        f.write_bytes(b"0" * 1024)
        holder["video"] = DownloadedVideo(path=f, mime_type="video/mp4", size_bytes=1024,
                                          platform=platform, temp_dir=d)
        return holder["video"]
    return fake_download


def run(coro):
    return asyncio.run(coro)


# ---------- gemini_service ----------

def test_tiktok_video_is_uploaded_polled_and_cleaned(monkeypatch, tmp_path):
    holder = {}
    monkeypatch.setattr(gemini_service, "download_video", fake_download_factory(tmp_path, holder))
    files = FakeFiles([types.FileState.PROCESSING, types.FileState.PROCESSING, types.FileState.ACTIVE])
    models = FakeModels()
    closed = install_fake_client(monkeypatch, files, models)

    result, meta = run(gemini_service.extract_video_details_with_gemini(TIKTOK_URL, "ctx"))

    assert result.place_name == "Taquería El Güero"
    assert meta["video_downloaded"] is True and meta["video_analyzed"] is True
    assert files.get_calls == 2
    contents = models.calls[0]
    assert isinstance(contents[0], types.Part)
    assert contents[0].file_data.file_uri == "https://gemini/files/abc"
    assert "Se adjunta el video" in contents[1]
    assert files.deleted == ["files/abc"]
    assert not holder["video"].temp_dir.exists()
    assert closed == [True]


def test_download_failure_falls_back_to_text(monkeypatch):
    monkeypatch.setattr(gemini_service, "download_video", lambda url, platform: None)
    files = FakeFiles([])
    models = FakeModels()
    install_fake_client(monkeypatch, files, models)

    result, meta = run(gemini_service.extract_video_details_with_gemini(IG_URL))

    assert result.place_name == "Taquería El Güero"
    assert meta["video_downloaded"] is False and meta["video_analyzed"] is False
    assert files.uploaded_paths == [] and files.deleted == []
    assert len(models.calls[0]) == 1 and "No se pudo acceder al video" in models.calls[0][0]


def test_failed_processing_still_deletes_remote_and_uses_text(monkeypatch, tmp_path):
    holder = {}
    monkeypatch.setattr(gemini_service, "download_video", fake_download_factory(tmp_path, holder))
    files = FakeFiles([types.FileState.PROCESSING, types.FileState.FAILED])
    models = FakeModels()
    install_fake_client(monkeypatch, files, models)

    result, meta = run(gemini_service.extract_video_details_with_gemini(TIKTOK_URL))

    assert meta["video_analyzed"] is False
    assert len(models.calls[0]) == 1
    assert files.deleted == ["files/abc"]
    assert not holder["video"].temp_dir.exists()


def test_polling_timeout_still_cleans(monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_FILE_ACTIVE_TIMEOUT_S", "0")
    config.get_settings.cache_clear()
    holder = {}
    monkeypatch.setattr(gemini_service, "download_video", fake_download_factory(tmp_path, holder))
    files = FakeFiles([types.FileState.PROCESSING] * 5)
    models = FakeModels()
    install_fake_client(monkeypatch, files, models)

    _, meta = run(gemini_service.extract_video_details_with_gemini(TIKTOK_URL))

    assert meta["video_analyzed"] is False
    assert files.deleted == ["files/abc"]


def test_generation_error_returns_fallback_and_cleans(monkeypatch, tmp_path):
    holder = {}
    monkeypatch.setattr(gemini_service, "download_video", fake_download_factory(tmp_path, holder))
    files = FakeFiles([types.FileState.ACTIVE])
    models = FakeModels(fail=True)
    closed = install_fake_client(monkeypatch, files, models)

    result, _ = run(gemini_service.extract_video_details_with_gemini(TIKTOK_URL))

    assert result.is_restricted_or_ambiguous is True
    assert "gemini boom" in (result.restriction_reason or "")
    assert files.deleted == ["files/abc"]
    assert not holder["video"].temp_dir.exists()
    assert closed == [True]


def test_no_api_key_skips_download(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    config.get_settings.cache_clear()

    def boom(*a, **k):
        raise AssertionError("no debería descargar sin API key")
    monkeypatch.setattr(gemini_service, "download_video", boom)

    result, _ = run(gemini_service.extract_video_details_with_gemini(TIKTOK_URL))
    assert result.is_restricted_or_ambiguous is True


def test_youtube_does_not_download(monkeypatch):
    def boom(*a, **k):
        raise AssertionError("YouTube no se descarga")
    monkeypatch.setattr(gemini_service, "download_video", boom)
    files = FakeFiles([])
    models = FakeModels()
    install_fake_client(monkeypatch, files, models)

    run(gemini_service.extract_video_details_with_gemini("https://youtu.be/xyz"))
    assert models.calls[0][0].file_data.file_uri == "https://youtu.be/xyz"


def test_oembed_url_is_encoded(monkeypatch):
    seen = []

    def handler(request: httpx.Request):
        seen.append(request.url)
        if request.url.path == "/oembed":
            return httpx.Response(200, json={"title": "t", "author_name": "a"})
        return httpx.Response(404)

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        gemini_service.httpx, "AsyncClient",
        lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw),
    )

    meta = run(REAL_FETCH_METADATA(TIKTOK_URL, "tiktok"))
    oembed = [u for u in seen if u.path == "/oembed"][0]
    assert oembed.params["url"] == TIKTOK_URL
    assert "lang" not in oembed.params  # el & de la URL original no se escapa al query
    assert meta["oembed_title"] == "t"


# ---------- video_downloader ----------

def test_downloader_rejects_foreign_hosts():
    assert video_downloader.download_video("https://eviltiktok.com/x", "tiktok") is None
    assert video_downloader.download_video("https://www.youtube.com/watch?v=1", "youtube") is None


class FakeYDL:
    instances = []

    def __init__(self, opts):
        self.opts = opts
        FakeYDL.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def download(self, urls):
        behavior = FakeYDL.behavior
        out = Path(self.opts["outtmpl"].replace("%(ext)s", "mp4"))
        if behavior == "ok":
            out.write_bytes(b"x" * 2048)
        elif behavior == "skip":  # yt-dlp se salta archivos > max_filesize sin error
            pass
        elif behavior == "login":
            raise video_downloader.yt_dlp.utils.DownloadError("login required")
        elif behavior == "deadline":
            for hook in self.opts["progress_hooks"]:
                hook({"status": "downloading"})


def _patch_ydl(monkeypatch, behavior):
    FakeYDL.behavior = behavior
    FakeYDL.instances = []
    monkeypatch.setattr(video_downloader.yt_dlp, "YoutubeDL", FakeYDL)


def test_downloader_success_and_options(monkeypatch):
    _patch_ydl(monkeypatch, "ok")
    video = video_downloader.download_video(TIKTOK_URL, "tiktok")
    try:
        assert video is not None and video.mime_type == "video/mp4" and video.size_bytes == 2048
        opts = FakeYDL.instances[0].opts
        assert opts["format"].startswith("best[height<=480][ext=mp4]")
        assert opts["max_filesize"] == 25 * 1024 * 1024
        assert opts["socket_timeout"] == 20
        assert "cookiefile" not in opts
    finally:
        video.cleanup()
    assert not video.temp_dir.exists()


@pytest.mark.parametrize("behavior", ["skip", "login"])
def test_downloader_failures_return_none_and_clean(monkeypatch, behavior, caplog):
    _patch_ydl(monkeypatch, behavior)
    assert video_downloader.download_video(IG_URL, "instagram") is None
    tmp_dir = Path(FakeYDL.instances[0].opts["outtmpl"]).parent
    assert not tmp_dir.exists()
    assert "No se pudo descargar" in caplog.text


def test_downloader_deadline(monkeypatch):
    monkeypatch.setenv("VIDEO_DOWNLOAD_TIMEOUT_S", "-1")
    config.get_settings.cache_clear()
    _patch_ydl(monkeypatch, "deadline")
    assert video_downloader.download_video(TIKTOK_URL, "tiktok") is None


def test_instagram_cookies_from_b64(monkeypatch):
    monkeypatch.setenv("YTDLP_COOKIES_B64", base64.b64encode(b"# Netscape HTTP Cookie File\n").decode())
    config.get_settings.cache_clear()
    _patch_ydl(monkeypatch, "ok")
    video = video_downloader.download_video(IG_URL, "instagram")
    cookie = FakeYDL.instances[0].opts["cookiefile"]
    assert Path(cookie).read_bytes().startswith(b"# Netscape")
    assert Path(cookie).parent == video.temp_dir
    video.cleanup()


def test_cookie_file_is_copied_not_used_directly(monkeypatch, tmp_path):
    original = tmp_path / "secret_cookies.txt"
    original.write_text("# Netscape HTTP Cookie File\n")
    monkeypatch.setenv("YTDLP_COOKIES_FILE", str(original))
    config.get_settings.cache_clear()
    _patch_ydl(monkeypatch, "ok")
    video = video_downloader.download_video(IG_URL, "instagram")
    assert FakeYDL.instances[0].opts["cookiefile"] != str(original)
    video.cleanup()
    assert original.exists()


# ---------- PATCH /extractions/{id} ----------

def test_patch_returns_map_url_and_restriction_reason(monkeypatch):
    row = {
        "id": "ext-1", "source_url": IG_URL, "platform": "instagram",
        "place_name": "Café Luna", "city_or_zone": "Coyoacán", "confidence": "high",
        "formatted_address": "Café Luna, Coyoacán, CDMX", "latitude": 19.35, "longitude": -99.16,
        "price_summary": "$150", "currency": "MXN", "activity_category": "Comida",
        "what_is_there": "Café", "recommended_for": [], "summary": "",
        "raw_payload": {"gemini": {"restriction_reason": "El video no decía precio"}},
    }

    class Q:
        def update(self, *_): return self
        def eq(self, *_): return self
        def execute(self): return SimpleNamespace(data=[row])

    from app.routers import videos
    monkeypatch.setattr(videos, "get_supabase_admin", lambda: SimpleNamespace(table=lambda _n: Q()))
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id="u1", email="a@b.c", full_name="A")

    resp = TestClient(app).patch("/api/v1/videos/extractions/ext-1", json={"price_summary": "$150"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["map_url"] == "https://www.google.com/maps/search/?api=1&query=19.35,-99.16"
    assert data["restriction_reason"] == "El video no decía precio"


# ---------- asistente ----------

def test_assistant_suggestions_use_async_client(monkeypatch):
    class AssistantModels:
        def __init__(self):
            self.calls = 0

        async def generate_content(self, *, model, contents, config):
            self.calls += 1
            return SimpleNamespace(
                parsed=gemini_service._AssistantPayload(reply="Va", suggestions=[]), text=None
            )

    models = AssistantModels()
    closed = install_fake_client(monkeypatch, FakeFiles([]), models)

    resp = run(gemini_service.generate_assistant_suggestions("plan barato", ["Comida"], 4))
    assert resp.reply == "Va" and models.calls == 1
    assert closed == [True]


def test_assistant_suggestions_fallback_on_error(monkeypatch):
    closed = install_fake_client(monkeypatch, FakeFiles([]), FakeModels(fail=True))
    resp = run(gemini_service.generate_assistant_suggestions("plan", [], 2))
    assert "No pude conectar con Gemini" in resp.reply
    assert closed == [True]
