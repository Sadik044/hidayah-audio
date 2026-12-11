// Hidayah Audio media Worker (Cloudflare) — serves audio + covers from the private R2 bucket `hidayah-audio`.
//
// Routes
//   POST|GET /audio-url            { episode_id }  -> short-lived signed stream URL (same response shape as the
//                                                      old Supabase edge function `get-audio-url`)
//   GET|HEAD /stream/<key>?exp&sig                  -> audio bytes from R2, Range/206 support
//   GET|HEAD /covers/<path>[?size=thumb]            -> public cover images (R2 key covers/<path>); ?size=thumb serves the
//                                                      400x400 WebP at covers/thumbs/<path with .webp>, falling back to full
//   PUT      /admin/upload?bucket=covers|audio&path=<path>   (admin AAL2 Supabase token required)
//   POST     /admin/delete  { bucket, path }                 (admin AAL2 Supabase token required)
//   GET      /admin/stats?days=1|7|30|all&series=<uuid>  (admin AAL2) -> play counts from Analytics Engine
//   GET|HEAD /db/rest/v1/<series|episodes|categories>?<postgrest query>
//                                                   -> read-only proxy to Supabase REST with the publishable key
//                                                      (public reads never touch *.supabase.co from the browser;
//                                                      some BD mobile networks can't reach it). Edge-cached 60 s.
//
// Bindings: BUCKET (R2 hidayah-audio), SIGNING_KEY (secret), SUPABASE_URL, SUPABASE_KEY (publishable, read-only),
//           PLAYS (Workers Analytics Engine dataset hidayah_audio_plays: one anonymous data point per successful public
//           /audio-url — blobs [episode_id, series_id], no IP / user agent / cookie stored).
//           CF_ACCOUNT_ID + CF_ANALYTICS_TOKEN (secrets; token scope = Account Analytics: Read) for /admin/stats.
//           CHECK_KEY (secret): requests to /audio-url carrying header X-Hidayah-Check: <CHECK_KEY> are Muse's own
//           postchecks and are NOT counted as plays.
// Admin = Supabase RPC public.is_admin_aal2() called with the caller's own JWT (same rule as the RLS policies).

const SIGNED_URL_EXPIRES_IN = 7200; // 2 h, same as the old edge function (long episodes, pause/seek)
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AUDIO_PATH = /^[a-z0-9_-]+\/[a-z0-9_-]+\.(mp3|m4a|aac|ogg|wav)$/;
const COVER_PATH = /^series\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/;
const THUMB_PATH = /^thumbs\/series\/[A-Za-z0-9._-]+\.webp$/;
const thumbOf = (coverPath) => 'thumbs/' + coverPath.replace(/\.[A-Za-z0-9]+$/, '') + '.webp';
const coverPathOk = (p) => COVER_PATH.test(p) || THUMB_PATH.test(p);
const LIMITS = { covers: 5 * 1024 * 1024, audio: 100 * 1024 * 1024 };
const MIME = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
};
const ALLOWED_ORIGINS = [
  'https://audio.hidayah-book.com',
  'https://hidayah-audio.vercel.app',
  'https://hidayah-audio.com',
  'https://www.hidayah-audio.com',
  'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173',
];
const PREVIEW = /^https:\/\/hidayah-audio(-[a-z0-9-]+)?\.vercel\.app$/i;

const rate = new Map();
let lastCleanup = Date.now();

const originOk = (o) => !!o && (ALLOWED_ORIGINS.includes(o) || PREVIEW.test(o));
function cors(req) {
  const o = req.headers.get('Origin');
  const h = {
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, range, prefer, accept, accept-profile, content-profile',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (originOk(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}
const json = (req, status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json', ...extra } });
const fail = (req, status, code, message, extra) => json(req, status, { success: false, error: { code, message } }, extra);
const extOf = (k) => (k.split('.').pop() || '').toLowerCase();

function limited(ip) {
  const now = Date.now();
  if (now - lastCleanup > 5 * 60 * 1000) {
    for (const [k, v] of rate) if (now > v.resetAt) rate.delete(k);
    lastCleanup = now;
  }
  const e = rate.get(ip);
  if (!e || now > e.resetAt) { rate.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS }); return 0; }
  if (e.count >= RATE_LIMIT_MAX) return Math.max(1, Math.ceil((e.resetAt - now) / 1000));
  e.count++;
  return 0;
}

// ---------- signing ----------
const enc = new TextEncoder();
let keyCache = null;
async function hmacKey(env) {
  if (!keyCache) keyCache = await crypto.subtle.importKey('raw', enc.encode(env.SIGNING_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return keyCache;
}
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function unb64url(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function sign(env, key, exp) {
  return b64url(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(key + '\n' + exp)));
}
async function verify(env, key, exp, sig) {
  try { return await crypto.subtle.verify('HMAC', await hmacKey(env), unb64url(sig), enc.encode(key + '\n' + exp)); }
  catch { return false; }
}

// ---------- supabase ----------
async function sb(env, path, token, init = {}) {
  return fetch(env.SUPABASE_URL + path, {
    ...init,
    headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + (token || env.SUPABASE_KEY), 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
}
async function isAdmin(env, token) {
  if (!token || token === env.SUPABASE_KEY) return false;
  const r = await sb(env, '/rest/v1/rpc/is_admin_aal2', token, { method: 'POST', body: '{}' });
  if (!r.ok) return false;
  return (await r.json()) === true;
}
const bearer = (req) => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
async function fetchEpisode(env, id, token) {
  const q = '/rest/v1/episodes?select=id,title,audio_path,published,series:series_id(id,title,published)&id=eq.' + id;
  const r = await sb(env, q, token);
  if (!r.ok) return { error: r.status };
  const rows = await r.json();
  return { row: rows[0] || null };
}

// ---------- public read proxy ----------
const DB_TABLES = new Set(['series', 'episodes', 'categories']);
const DB_TTL = 60;
async function dbRead(req, env, url, ctx) {
  const table = url.pathname.slice('/db/rest/v1/'.length);
  if (!DB_TABLES.has(table)) return fail(req, 404, 'NOT_FOUND', 'Not found.');
  if (url.search.length > 4096) return fail(req, 414, 'URI_TOO_LONG', 'Query too long.');
  const accept = req.headers.get('Accept') || 'application/json';
  const prefer = req.headers.get('Prefer') || '';
  const profile = req.headers.get('Accept-Profile') || '';
  if (profile && profile !== 'public') return fail(req, 400, 'INVALID_INPUT', 'Unknown schema.');
  const cache = caches.default;
  const key = new Request(url.origin + '/__db/' + table + url.search + (url.search ? '&' : '?') +
    '__m=' + req.method + '&__a=' + encodeURIComponent(accept) + '&__p=' + encodeURIComponent(prefer), { method: 'GET' });
  let res = await cache.match(key);
  if (!res) {
    const up = await fetch(env.SUPABASE_URL + '/rest/v1/' + table + url.search, {
      method: req.method,
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, Accept: accept, ...(prefer ? { Prefer: prefer } : {}) },
    });
    const h = new Headers();
    for (const n of ['Content-Type', 'Content-Range', 'Preference-Applied']) { const v = up.headers.get(n); if (v) h.set(n, v); }
    h.set('Cache-Control', 'public, max-age=' + DB_TTL);
    res = new Response(req.method === 'HEAD' ? null : await up.arrayBuffer(), { status: up.status, headers: h });
    if (up.status === 200 || up.status === 206) ctx.waitUntil(cache.put(key, res.clone()));
  }
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors(req))) out.headers.set(k, v);
  out.headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Preference-Applied');
  out.headers.set('X-Content-Type-Options', 'nosniff');
  return out;
}

// ---------- handlers ----------
async function audioUrl(req, env, url) {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown-ip';
  const wait = limited(ip);
  if (wait) return fail(req, 429, 'RATE_LIMIT_EXCEEDED', 'Too many audio requests from your IP address. Please wait before trying again.', { 'Retry-After': String(wait) });

  let id = url.searchParams.get('episode_id') || url.searchParams.get('id');
  if (req.method === 'POST') {
    const text = await req.text();
    if (text.length > 2048) return fail(req, 413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size.');
    try { const b = text ? JSON.parse(text) : null; if (b && typeof b === 'object') id = b.episode_id || b.id || id; }
    catch { return fail(req, 400, 'INVALID_JSON', 'Invalid JSON payload provided in request body.'); }
  }
  if (!id || typeof id !== 'string' || !UUID.test(id.trim())) return fail(req, 400, 'INVALID_INPUT', 'A valid UUID episode identifier is required (parameter: episode_id or id).');
  id = id.trim();

  const token = bearer(req);
  let { row, error } = await fetchEpisode(env, id, null); // public view (RLS: published only)
  let preview = false;
  if (error) return fail(req, 500, 'DATABASE_ERROR', 'An error occurred while fetching episode records.');
  const published = row && row.published === true && row.series && row.series.published === true;
  if (!published) {
    if (!token || token === env.SUPABASE_KEY) {
      if (!row) return fail(req, 404, 'NOT_FOUND', 'Episode not found.');
      return fail(req, 403, 'FORBIDDEN', 'This audio content is unpublished or currently unavailable.');
    }
    if (!(await isAdmin(env, token))) return fail(req, 403, 'FORBIDDEN_ELEVATION_REQUIRED', 'Elevated AAL2 administrator authentication is required to preview unpublished audio.');
    ({ row, error } = await fetchEpisode(env, id, token)); // admin view (RLS: all rows)
    if (error) return fail(req, 500, 'DATABASE_ERROR', 'An error occurred while fetching episode records.');
    if (!row) return fail(req, 404, 'NOT_FOUND', 'Episode not found.');
    preview = !(row.published === true && row.series && row.series.published === true);
  }
  if (!row.series) return fail(req, 404, 'SERIES_NOT_FOUND', 'Parent series associated with this episode was not found.');
  if (!row.audio_path) return fail(req, 404, 'AUDIO_NOT_FOUND', 'No audio file reference is associated with this episode.');

  const isCheck = !!env.CHECK_KEY && req.headers.get('X-Hidayah-Check') === env.CHECK_KEY;
  if (!preview && !isCheck && env.PLAYS) {
    try { env.PLAYS.writeDataPoint({ indexes: [row.id], blobs: [row.id, row.series.id || ''], doubles: [1] }); } catch { /* counting must never block playback */ }
  }

  const exp = Math.floor(Date.now() / 1000) + SIGNED_URL_EXPIRES_IN;
  const sig = await sign(env, row.audio_path, exp);
  const signed = url.origin + '/stream/' + row.audio_path.split('/').map(encodeURIComponent).join('/') + '?exp=' + exp + '&sig=' + sig;
  return json(req, 200, {
    success: true,
    data: { episode_id: row.id, title: row.title, series_title: row.series.title, signed_url: signed, expires_in: SIGNED_URL_EXPIRES_IN, ...(preview ? { is_preview: true } : {}) },
  }, { 'Cache-Control': preview ? 'no-store' : 'private, max-age=120' });
}

function parseRange(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h || '');
  if (!m) return null;
  let start, end;
  if (m[1] === '') { const n = Number(m[2]); if (!n) return 'bad'; start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start > end || start >= size) return 'bad';
  return { start, end };
}

async function serveObject(req, env, key, cacheControl) {
  const head = await env.BUCKET.head(key);
  if (!head) return new Response('Not found', { status: 404, headers: cors(req) });
  const size = head.size;
  const type = (head.httpMetadata && head.httpMetadata.contentType) || MIME[extOf(key)] || 'application/octet-stream';
  const base = { ...cors(req), 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cacheControl, ETag: head.httpEtag, 'X-Content-Type-Options': 'nosniff' };
  const range = parseRange(req.headers.get('Range'), size);
  if (range === 'bad') return new Response(null, { status: 416, headers: { ...base, 'Content-Range': 'bytes */' + size } });
  if (req.method === 'HEAD') return new Response(null, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
  if (range) {
    const obj = await env.BUCKET.get(key, { range: { offset: range.start, length: range.end - range.start + 1 } });
    return new Response(obj.body, { status: 206, headers: { ...base, 'Content-Length': String(range.end - range.start + 1), 'Content-Range': `bytes ${range.start}-${range.end}/${size}` } });
  }
  const obj = await env.BUCKET.get(key);
  return new Response(obj.body, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
}

async function stream(req, env, url) {
  const key = decodeURIComponent(url.pathname.slice('/stream/'.length));
  const exp = Number(url.searchParams.get('exp'));
  const sig = url.searchParams.get('sig') || '';
  if (!AUDIO_PATH.test(key) || !exp || !sig) return new Response('Bad request', { status: 400, headers: cors(req) });
  if (exp < Date.now() / 1000) return new Response('Link expired', { status: 403, headers: cors(req) });
  if (!(await verify(env, key, exp, sig))) return new Response('Forbidden', { status: 403, headers: cors(req) });
  return serveObject(req, env, key, 'private, max-age=3600');
}

async function cover(req, env, url, ctx) {
  const path = decodeURIComponent(url.pathname.slice('/covers/'.length));
  if (!COVER_PATH.test(path)) return new Response('Not found', { status: 404 });
  const cache = caches.default;
  const thumb = url.searchParams.get('size') === 'thumb';
  const cacheKey = new Request(url.origin + url.pathname + (thumb ? '?size=thumb' : ''), { method: 'GET' });
  if (req.method === 'GET' && !req.headers.get('Range')) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }
  let res = null;
  if (thumb) {
    res = await serveObject(req, env, 'covers/' + thumbOf(path), 'public, max-age=604800');
    if (res.status === 404) res = null; // no thumbnail yet -> full cover
  }
  if (!res) res = await serveObject(req, env, 'covers/' + path, 'public, max-age=604800');
  if (req.method === 'GET' && res.status === 200) {
    const out = new Response(res.body, res);
    out.headers.set('Access-Control-Allow-Origin', '*');
    out.headers.delete('Vary');
    ctx.waitUntil(cache.put(cacheKey, out.clone()));
    return out;
  }
  return res;
}

async function adminUpload(req, env, url) {
  if (!(await isAdmin(env, bearer(req)))) return fail(req, 403, 'FORBIDDEN_ELEVATION_REQUIRED', 'Admin (AAL2) login required.');
  const bucket = url.searchParams.get('bucket');
  const path = url.searchParams.get('path') || '';
  if (bucket !== 'covers' && bucket !== 'audio') return fail(req, 400, 'INVALID_INPUT', 'Unknown bucket.');
  if (!(bucket === 'audio' ? AUDIO_PATH.test(path) : coverPathOk(path))) return fail(req, 400, 'INVALID_INPUT', 'Invalid path.');
  // Trust the browser-detected type when it is an allowed one for this bucket (a .png name can hold WebP bytes).
  const sent = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const allowed = bucket === 'audio' ? ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav'] : ['image/jpeg', 'image/png', 'image/webp'];
  const type = allowed.includes(sent) ? sent : MIME[extOf(path)];
  const len = Number(req.headers.get('Content-Length') || 0);
  if (!len) return fail(req, 411, 'LENGTH_REQUIRED', 'Content-Length is required.');
  if (len > LIMITS[bucket]) return fail(req, 413, 'PAYLOAD_TOO_LARGE', 'File too large.');
  const key = bucket === 'audio' ? path : 'covers/' + path;
  if (await env.BUCKET.head(key)) return fail(req, 409, 'ALREADY_EXISTS', 'A file already exists at this path.');
  const obj = await env.BUCKET.put(key, req.body, { httpMetadata: { contentType: type } });
  return json(req, 200, { success: true, data: { path, size: obj.size } });
}

// ---------- admin listening stats (Workers Analytics Engine SQL API) ----------
const STATS_TTL = 300; // 5 min Worker cache
const DHAKA_DAY = "toDate(timestamp + INTERVAL '6' HOUR)";
async function aeSql(env, q) {
  const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/analytics_engine/sql', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN }, body: q + ' FORMAT JSON',
  });
  if (!r.ok) throw new Error('AE ' + r.status);
  return ((await r.json()).data) || [];
}
async function adminStats(req, env, url, ctx) {
  if (!(await isAdmin(env, bearer(req)))) return fail(req, 403, 'FORBIDDEN_ELEVATION_REQUIRED', 'Admin (AAL2) login required.');
  if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return fail(req, 503, 'NOT_CONFIGURED', 'Stats are not configured.');
  const d = url.searchParams.get('days') || '7';
  if (!['1', '7', '30', 'all'].includes(d)) return fail(req, 400, 'INVALID_INPUT', 'days must be 1, 7, 30 or all.');
  const series = (url.searchParams.get('series') || '').trim();
  if (series && !UUID.test(series)) return fail(req, 400, 'INVALID_INPUT', 'Invalid series id.');
  const noStore = { 'Cache-Control': 'private, no-store' };
  const cacheKey = new Request('https://stats.internal/admin-stats?days=' + d + '&series=' + series, { method: 'GET' });
  const hit = await caches.default.match(cacheKey);
  if (hit) return json(req, 200, await hit.json(), noStore);
  // AE keeps 90 days. "1" = today in Dhaka; 7/30 = last N Dhaka calendar days incl. today.
  const DAY = 86400, nowS = Math.floor(Date.now() / 1000);
  const dhakaMidnight = Math.floor((nowS + 6 * 3600) / DAY) * DAY - 6 * 3600; // today 00:00 Dhaka (unix s)
  const win = (nDays) => "timestamp > NOW() - INTERVAL '" + (nowS - (dhakaMidnight - (nDays - 1) * DAY)) + "' SECOND";
  const sf = series ? " AND blob2 = '" + series + "'" : '';
  const where = ' FROM hidayah_audio_plays WHERE ' + (d === 'all' ? "timestamp > NOW() - INTERVAL '90' DAY" : win(Number(d))) + sf;
  const daily = (d === 'all' ? "timestamp > NOW() - INTERVAL '90' DAY" : win(Math.max(Number(d), 7))) + sf;
  try {
    const [tot, days, eps] = await Promise.all([
      aeSql(env, 'SELECT SUM(_sample_interval) AS plays' + where),
      aeSql(env, 'SELECT ' + DHAKA_DAY + ' AS day, SUM(_sample_interval) AS plays FROM hidayah_audio_plays WHERE ' + daily + ' GROUP BY day ORDER BY day'),
      aeSql(env, 'SELECT blob1 AS episode_id, blob2 AS series_id, SUM(_sample_interval) AS plays' + where + ' GROUP BY episode_id, series_id ORDER BY plays DESC LIMIT 2000'),
    ]);
    const n = (v) => Math.round(Number(v) || 0);
    const body = {
      success: true,
      data: {
        days: d, series: series || null, generated_at: new Date().toISOString(),
        total: n(tot[0] && tot[0].plays),
        daily: days.map((r) => ({ day: String(r.day).slice(0, 10), plays: n(r.plays) })),
        episodes: eps.map((r) => ({ episode_id: r.episode_id, series_id: r.series_id, plays: n(r.plays) })),
      },
    };
    ctx.waitUntil(caches.default.put(cacheKey, new Response(JSON.stringify(body), { headers: { 'Cache-Control': 'max-age=' + STATS_TTL } })));
    return json(req, 200, body, noStore);
  } catch (e) {
    return fail(req, 502, 'STATS_UNAVAILABLE', 'Could not read play counts.', noStore);
  }
}

async function adminDelete(req, env) {
  if (!(await isAdmin(env, bearer(req)))) return fail(req, 403, 'FORBIDDEN_ELEVATION_REQUIRED', 'Admin (AAL2) login required.');
  let b;
  try { b = await req.json(); } catch { return fail(req, 400, 'INVALID_JSON', 'Invalid JSON.'); }
  const { bucket, path } = b || {};
  if (bucket !== 'covers' && bucket !== 'audio') return fail(req, 400, 'INVALID_INPUT', 'Unknown bucket.');
  if (!(bucket === 'audio' ? AUDIO_PATH.test(path || '') : coverPathOk(path || ''))) return fail(req, 400, 'INVALID_INPUT', 'Invalid path.');
  await env.BUCKET.delete(bucket === 'audio' ? path : 'covers/' + path);
  if (bucket === 'covers' && COVER_PATH.test(path)) await env.BUCKET.delete('covers/' + thumbOf(path)); // its thumbnail too
  return json(req, 200, { success: true, data: true });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const origin = req.headers.get('Origin');
    const isMedia = p.startsWith('/stream/') || p.startsWith('/covers/');
    // Browsers send Origin on fetch/XHR; reject unknown sites (media/img tags are covered by the signature / are public).
    if (origin && !isMedia && !originOk(origin)) return fail(req, 403, 'CORS_ORIGIN_NOT_ALLOWED', 'The request origin is not permitted by CORS policy.');
    try {
      if (p === '/audio-url' && (req.method === 'POST' || req.method === 'GET')) return await audioUrl(req, env, url);
      if (p.startsWith('/stream/') && (req.method === 'GET' || req.method === 'HEAD')) return await stream(req, env, url);
      if (p.startsWith('/covers/') && (req.method === 'GET' || req.method === 'HEAD')) return await cover(req, env, url, ctx);
      if (p.startsWith('/db/rest/v1/') && (req.method === 'GET' || req.method === 'HEAD')) return await dbRead(req, env, url, ctx);
      if (p === '/admin/upload' && (req.method === 'PUT' || req.method === 'POST')) return await adminUpload(req, env, url);
      if (p === '/admin/stats' && req.method === 'GET') return await adminStats(req, env, url, ctx);
      if (p === '/admin/delete' && req.method === 'POST') return await adminDelete(req, env);
      if (p === '/' ) return new Response('Hidayah Audio media', { headers: { 'Content-Type': 'text/plain' } });
      return fail(req, 404, 'NOT_FOUND', 'Not found.');
    } catch (e) {
      return fail(req, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred while processing the request.');
    }
  },
};
