import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';
import { registerSupabaseClient } from './supabaseLoader';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase URL or Anon Key is missing in environment variables. Check .env configuration.');
}

/** Full supabase-js client. Import only from admin/auth code (lazy chunks). */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

registerSupabaseClient(supabase);
