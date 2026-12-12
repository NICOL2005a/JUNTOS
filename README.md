# Juntos — "Citas para to2"

Aplicación full-stack con estética **Y2K + Retro Windows 9x + Bubbly/Pixel** para organizar salidas y citas en grupos de **2 a 20 personas** (pareja, amigos y familia), con extracción inteligente de lugares, precios y actividades desde links de video usando **Gemini** (`google-genai`), **Supabase** (PostgreSQL + Auth + Storage) y despliegue en **Railway**.

## Estructura del Repositorio

- `backend/` — API REST en Python 3.11+ con FastAPI (`/api/v1/...`, `GET /health`, `Dockerfile`).
- `frontend/` — Aplicación web *mobile-first* en Next.js (App Router), TypeScript y Tailwind CSS 
- `supabase/schema.sql` — Esquema SQL completo con trigger de máximo 20 miembros por Room, políticas RLS y buckets `avatars`, `room-covers` y `gallery-photos`.


## Desarrollo Local

```bash
# Backend
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
