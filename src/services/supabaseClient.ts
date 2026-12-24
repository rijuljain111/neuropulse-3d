import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = import.meta.env ?? {};
const supabaseUrl =
  typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
const supabaseKey =
  typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === 'string' &&
  env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
    ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
    : typeof env.VITE_SUPABASE_ANON_KEY === 'string'
      ? env.VITE_SUPABASE_ANON_KEY.trim()
      : '';

let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}
