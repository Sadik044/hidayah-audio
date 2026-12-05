import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';

/**
 * Lazy access to the full supabase-js client (auth, admin, storage).
 * Public listeners never log in, so the ~60 KB (gzip) client is only downloaded
 * when an admin session exists, an /admin page is opened, or admin code loads it.
 */
type Client = SupabaseClient<Database>;

let client: Client | null = null;
let pending: Promise<Client> | null = null;
const listeners: Array<(c: Client) => void> = [];

/** Called by supabaseClient.ts as soon as the client module is evaluated. */
export function registerSupabaseClient(c: Client): void {
  if (client) return;
  client = c;
  listeners.splice(0).forEach((cb) => {
    try {
      cb(c);
    } catch (err) {
      console.error('Supabase loaded listener failed:', err);
    }
  });
}

export function getSupabase(): Promise<Client> {
  if (client) return Promise.resolve(client);
  if (!pending) {
    pending = import('./supabaseClient').then((m) => {
      registerSupabaseClient(m.supabase);
      return m.supabase;
    });
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

/** Runs cb once the client is loaded (immediately if already loaded). */
export function onSupabaseLoaded(cb: (c: Client) => void): () => void {
  if (client) {
    cb(client);
    return () => {};
  }
  listeners.push(cb);
  return () => {
    const i = listeners.indexOf(cb);
    if (i !== -1) listeners.splice(i, 1);
  };
}

/** True when supabase-js has stored an auth session in this browser. */
export function hasStoredSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token') && localStorage.getItem(key)) {
        return true;
      }
    }
  } catch {
    // localStorage unavailable
  }
  return false;
}
