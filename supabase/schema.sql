CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Perfiles de usuario (vinculados a auth.users de Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  bio TEXT DEFAULT '',
  avatar_url TEXT,
  tastes TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Rooms (grupos de 2 a 20 personas)
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  icon_key TEXT NOT NULL DEFAULT 'sparkles',
  cover_url TEXT,
  invite_code TEXT NOT NULL UNIQUE DEFAULT substr(encode(gen_random_bytes(4), 'hex'), 1, 8),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Miembros de cada Room (máximo 20 por regla de negocio)
CREATE TABLE IF NOT EXISTS public.room_members (
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

CREATE OR REPLACE FUNCTION public.enforce_room_max_members()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  current_count INT;
BEGIN
  SELECT COUNT(*) INTO current_count FROM public.room_members WHERE room_id = NEW.room_id;
  IF current_count >= 20 THEN
    RAISE EXCEPTION 'Una Room permite un máximo de 20 miembros.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_room_max_members ON public.room_members;
CREATE TRIGGER trg_room_max_members
BEFORE INSERT ON public.room_members
FOR EACH ROW
EXECUTE FUNCTION public.enforce_room_max_members();

-- 4. Extracciones de Gemini desde links de video (lugares, precios y qué hay)
CREATE TABLE IF NOT EXISTS public.video_extractions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  source_url TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'other',
  place_name TEXT,
  city_or_zone TEXT,
  formatted_address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  price_summary TEXT,
  estimated_price_min NUMERIC(10, 2),
  estimated_price_max NUMERIC(10, 2),
  currency TEXT NOT NULL DEFAULT 'MXN',
  activity_category TEXT,
  what_is_there TEXT,
  recommended_for TEXT[] NOT NULL DEFAULT '{}',
  summary TEXT,
  confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('high', 'medium', 'low', 'none')),
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Planes / Actividades propuestas (en catálogo o dentro de una Room)
CREATE TABLE IF NOT EXISTS public.plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  video_extraction_id UUID REFERENCES public.video_extractions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  place_name TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  price_summary TEXT,
  estimated_price_min NUMERIC(10, 2),
  estimated_price_max NUMERIC(10, 2),
  currency TEXT NOT NULL DEFAULT 'MXN',
  image_url TEXT,
  match_percentage INT CHECK (match_percentage >= 0 AND match_percentage <= 100),
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('catalog', 'proposed', 'voting', 'scheduled', 'completed')),
  target_votes INT NOT NULL DEFAULT 5,
  scheduled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Votos sobre planes
CREATE TABLE IF NOT EXISTS public.plan_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, user_id)
);

-- 7. Mensajes del chat en Rooms
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  shared_url TEXT,
  video_extraction_id UUID REFERENCES public.video_extractions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Galería de fotos compartidas
CREATE TABLE IF NOT EXISTS public.gallery_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.plans(id) ON DELETE SET NULL,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Eventos en Calendario
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.plans(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  location_name TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para consultas frecuentes
CREATE INDEX IF NOT EXISTS idx_room_members_user ON public.room_members(user_id);
CREATE INDEX IF NOT EXISTS idx_plans_room ON public.plans(room_id);
CREATE INDEX IF NOT EXISTS idx_plans_category ON public.plans(category);
CREATE INDEX IF NOT EXISTS idx_messages_room_created ON public.messages(room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_gallery_room_created ON public.gallery_photos(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calendar_room_start ON public.calendar_events(room_id, start_at);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

-- Políticas RLS básicas (usuarios autenticados)
CREATE POLICY "Profiles viewable by authenticated users"
ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE POLICY "Members can view rooms they belong to"
ON public.rooms FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  OR EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = id AND rm.user_id = auth.uid())
);

CREATE POLICY "Authenticated users can create rooms"
ON public.rooms FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());

CREATE POLICY "Members can view room_members of their rooms"
ON public.room_members FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = room_id AND rm.user_id = auth.uid())
);

CREATE POLICY "Users can join rooms"
ON public.room_members FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY "Room members can view and post messages"
ON public.messages FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = messages.room_id AND rm.user_id = auth.uid()))
WITH CHECK (sender_id = auth.uid() AND EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = messages.room_id AND rm.user_id = auth.uid()));

CREATE POLICY "Room members can view and manage plans"
ON public.plans FOR ALL TO authenticated
USING (
  room_id IS NULL
  OR EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = plans.room_id AND rm.user_id = auth.uid())
);

CREATE POLICY "Authenticated users can vote on accessible plans"
ON public.plan_votes FOR ALL TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Room members can manage gallery photos"
ON public.gallery_photos FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = gallery_photos.room_id AND rm.user_id = auth.uid()))
WITH CHECK (uploaded_by = auth.uid() AND EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = gallery_photos.room_id AND rm.user_id = auth.uid()));

CREATE POLICY "Room members can manage calendar events"
ON public.calendar_events FOR ALL TO authenticated
USING (
  room_id IS NULL
  OR EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = calendar_events.room_id AND rm.user_id = auth.uid())
);

CREATE POLICY "Authenticated users can use video extractions"
ON public.video_extractions FOR ALL TO authenticated
USING (requested_by = auth.uid() OR requested_by IS NULL)
WITH CHECK (requested_by = auth.uid() OR requested_by IS NULL);

-- Buckets de Supabase Storage para avatares, portadas de rooms y galería
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', true),
  ('room-covers', 'room-covers', true),
  ('gallery-photos', 'gallery-photos', true)
ON CONFLICT (id) DO NOTHING;
