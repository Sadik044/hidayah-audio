import { PostgrestClient } from '@supabase/postgrest-js';
import type { Database } from '../types/database.types';

/**
 * Public content reads (series, episodes, categories) go through the Cloudflare media Worker
 * (`/db/rest/v1/...`, read-only, edge-cached ~60 s), which forwards them to Supabase REST with the
 * publishable key. Listeners' browsers never call *.supabase.co directly — some Bangladeshi mobile
 * networks fail to reach it while Cloudflare stays reachable. Source: cloudflare/media-worker/worker.js
 * Admin/auth keeps using supabase-js on supabase.co (src/lib/supabaseClient.ts).
 */
const mediaBase = (
  import.meta.env.VITE_MEDIA_URL || 'https://hidayah-audio-media.sadikislam2386.workers.dev'
).replace(/\/+$/, '');

export const publicDb = new PostgrestClient<Database>(`${mediaBase}/db/rest/v1`);
