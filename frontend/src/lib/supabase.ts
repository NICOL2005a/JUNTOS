import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://jeqqullpiyiyzewvavel.supabase.co"
)
  .trim()
  .replace(/^["']|["']$/g, "");

const supabaseAnonKey = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_fwrklE129qtxVhaDxGx5yQ_fLgN7Gj6"
)
  .trim()
  .replace(/^["']|["']$/g, "");

export const isSupabaseConfigured =
  (supabaseUrl.startsWith("http://") || supabaseUrl.startsWith("https://")) &&
  Boolean(supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;