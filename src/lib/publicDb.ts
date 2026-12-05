import { PostgrestClient } from '@supabase/postgrest-js';
import type { Database } from '../types/database.types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

/**
 * Lightweight read-only client for public content (series, episodes, categories).
 * Same query builder as supabase-js, without the auth/storage/realtime code.
 */
export const publicDb = new PostgrestClient<Database>(`${supabaseUrl}/rest/v1`, {
  headers: { apikey: supabaseAnonKey },
});
