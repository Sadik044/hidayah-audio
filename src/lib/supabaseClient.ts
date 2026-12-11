import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';
import { registerSupabaseClient } from './supabaseLoader';

// Public project URL + publishable (read-only) key as fallbacks, so Cloudflare Workers Builds works
// without dashboard build variables. These values already ship in the public site bundle.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://ekfkudfssepfipqtmgyq.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_XP7MwlbjWxvZgUacuFXNgA_Bhqf6_9j';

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
