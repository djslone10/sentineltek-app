import { createClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'sentineltek_supabase_url';
const STORAGE_ANON_KEY = 'sentineltek_supabase_anon_key';

let cachedClient = null;
let cachedKey = '';

export function getCloudConfig() {
  const url =
    (typeof window !== 'undefined' && localStorage.getItem(STORAGE_URL_KEY)) ||
    import.meta.env.VITE_SUPABASE_URL ||
    '';
  const anonKey =
    (typeof window !== 'undefined' && localStorage.getItem(STORAGE_ANON_KEY)) ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    '';
  return { url: url.trim(), anonKey: anonKey.trim() };
}

export function saveCloudConfig(url, anonKey) {
  if (typeof window === 'undefined') return;
  const cleanUrl = (url || '').trim();
  const cleanKey = (anonKey || '').trim();
  if (!cleanUrl || !cleanKey) {
    localStorage.removeItem(STORAGE_URL_KEY);
    localStorage.removeItem(STORAGE_ANON_KEY);
  } else {
    localStorage.setItem(STORAGE_URL_KEY, cleanUrl);
    localStorage.setItem(STORAGE_ANON_KEY, cleanKey);
  }
  cachedClient = null;
  cachedKey = '';
}

export function getSupabaseClient() {
  const { url, anonKey } = getCloudConfig();
  if (!url || !anonKey) return null;
  const sig = `${url}|${anonKey}`;
  if (cachedClient && cachedKey === sig) return cachedClient;
  cachedClient = createClient(url, anonKey, {
    realtime: { params: { eventsPerSecond: 5 } },
  });
  cachedKey = sig;
  return cachedClient;
}
