import { supabase } from "./supabase";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://juntos-production-f26411d3.up.railway.app")
  .trim()
  .replace(/^["']|["']$/g, "")
  .replace(/\/+$/, "");

export type LocationConfidence = "high" | "medium" | "low" | "none";
export type RecommendedGroup = "pareja" | "amigos" | "familia";

export interface VideoExtraction {
  id?: string | null;
  source_url: string;
  platform: string;
  place_name?: string | null;
  city_or_zone?: string | null;
  address_hint?: string | null;
  location_confidence: LocationConfidence;
  formatted_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  map_url?: string | null;
  price_summary: string;
  estimated_price_min?: number | null;
  estimated_price_max?: number | null;
  currency: string;
  price_notes?: string | null;
  category: string;
  what_is_there: string;
  recommended_for?: (RecommendedGroup | string)[] | null;
  suggested_title: string;
  summary: string;
  is_restricted_or_ambiguous: boolean;
  restriction_reason?: string | null;
  match_percentage?: number | null;
}

export interface PlanItem {
  id: string;
  room_id?: string | null;
  title: string;
  description: string;
  category: string;
  place_name?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  price_summary?: string | null;
  currency?: string;
  match_percentage?: number | null;
  status: string;
  target_votes: number;
  votes_count: number;
  yes_votes?: number;
  no_votes?: number;
  user_voted: boolean;
  user_vote?: "yes" | "no" | null;
  is_accepted?: boolean;
  scheduled_at?: string | null;
}

export interface AssistantSuggestionItem {
  title: string;
  category: string;
  place_name: string;
  price_summary: string;
  what_is_there: string;
  match_percentage: number;
  recommended_for: string[];
  reason: string;
}

export interface AssistantSuggestResponse {
  reply: string;
  suggestions: AssistantSuggestionItem[];
  extracted_video?: VideoExtraction | null;
}

export interface RoomItem {
  id: string;
  name: string;
  description: string;
  icon_key: string;
  cover_url?: string | null;
  invite_code: string;
  member_count: number;
  max_members: number;
}

export interface CalendarEventItem {
  id: string;
  room_id?: string | null;
  title: string;
  location_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  start_at: string;
  end_at?: string | null;
}

export interface ChatMessageItem {
  id: string;
  room_id: string;
  sender_id: string;
  sender_name?: string | null;
  content: string;
  shared_url?: string | null;
  extraction?: VideoExtraction | null;
  created_at?: string | null;
}

export interface GalleryPhotoItem {
  id: string;
  room_id: string;
  image_url: string;
  caption: string;
  created_at?: string | null;
}

async function getAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem("juntos_access_token");
  if (stored) return stored;
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || `Error HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}
