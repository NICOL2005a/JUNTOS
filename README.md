# Juntos — "Citas para to2"

Aplicación full-stack con estética **Y2K + Retro Windows 9x + Bubbly/Pixel** para organizar salidas y citas en grupos de **2 a 20 personas** (pareja, amigos y familia), con extracción inteligente de lugares, precios y actividades desde links de video usando **Gemini** (`google-genai`), **Supabase** (PostgreSQL + Auth + Storage) y despliegue en **Railway**.

## Estructura del Repositorio

- `backend/` — API REST en Python 3.11+ con FastAPI (`/api/v1/...`, `GET /health`, `Dockerfile`).
- `frontend/` — Aplicación web *mobile-first* en Next.js (App Router), TypeScript y Tailwind CSS con las **15 pantallas**.
- `supabase/schema.sql` — Esquema SQL completo con trigger de máximo 20 miembros por Room, políticas RLS y buckets `avatars`, `room-covers` y `gallery-photos`.

## Despliegue en Railway (2 Servicios)

1. **Base de datos (Supabase):** Ejecuta `supabase/schema.sql` en el SQL Editor de tu proyecto Supabase.
2. **Servicio Backend (FastAPI):**
   - Crea un servicio en Railway apuntando a la carpeta `backend/` (usará `backend/Dockerfile`).
   - Configura las variables de entorno: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `MAPS_API_KEY`, `CORS_ORIGINS`, `PORT=8000`.
   - Healthcheck: `/health`.
3. **Servicio Frontend (Next.js):**
   - Crea un segundo servicio en Railway apuntando a la carpeta `frontend/` (usará `frontend/Dockerfile`).
   - Configura `NEXT_PUBLIC_API_URL` con la URL pública de tu backend en Railway, además de `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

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
