// Hidayah Audio frontend Worker (audio.hidayah-book.com). Serves the Vite build as static assets
// and ports api/page.js (series/episode server-render) and api/sitemap.js from the old Vercel setup.
// ---- page shell (ported from api/page.js) ----
// Facebook/WhatsApp crawlers don't run JavaScript, so this function returns the
// normal app HTML with that page's own title, description, share image and a
// plain-text summary inside #root (React replaces it as soon as the app loads).
const SITE = 'https://audio.hidayah-book.com';
const SITE_NAME = 'হিদায়াহ অডিও';
const SUPABASE_URL = 'https://ekfkudfssepfipqtmgyq.supabase.co';
// Publishable (read-only, public) key — the same one shipped in the site bundle.
const SUPABASE_KEY = 'sb_publishable_XP7MwlbjWxvZgUacuFXNgA_Bhqf6_9j';
const DEFAULT_IMAGE = SITE + '/og-image.jpg';
const MEDIA = 'https://hidayah-audio-media.sadikislam2386.workers.dev';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function db(query) {
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + query, {
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
  });
  if (!r.ok) throw new Error('db ' + r.status);
  return r.json();
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n = 160) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
};
const bnDigits = (s) => String(s).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const minutes = (sec) => bnDigits(Math.max(1, Math.round((Number(sec) || 0) / 60))) + ' মিনিট';

function coverUrl(path) {
  if (!path || typeof path !== 'string' || !path.trim()) return DEFAULT_IMAGE;
  if (/^https?:\/\//.test(path)) {
    const at = path.indexOf('/storage/v1/object/public/covers/');
    if (at === -1) return path;
    path = decodeURIComponent(path.slice(at + '/storage/v1/object/public/covers/'.length));
  }
  let p = path.trim().replace(/^\/+/, '');
  if (p.startsWith('covers/')) p = p.slice(7).replace(/^\/+/, '');
  return MEDIA + '/covers/' + p.split('/').map(encodeURIComponent).join('/');
}

// Self-referencing canonical (clean URL, no query/tracking params) so Google
// does not treat every SPA route as a duplicate of the homepage.
function withCanonical(html, url) {
  const tag = '<link rel="canonical" href="' + esc(url) + '" />';
  if (/<link rel="canonical"[^>]*>/.test(html)) {
    return html.replace(/<link rel="canonical"[^>]*>/, tag);
  }
  return html.replace('</head>', '    ' + tag + '\n  </head>');
}

function setMeta(html, { title, description, url, image, type, jsonLd, body }) {
  const t = esc(title), d = esc(description), u = esc(url), i = esc(image);
  const swap = (h, re, val) => h.replace(re, (m) => m.replace(/content="[^"]*"/, 'content="' + val + '"'));
  let h = html.replace(/<title>[\s\S]*?<\/title>/, '<title>' + t + '</title>');
  h = swap(h, /<meta name="description"[^>]*>/, d);
  h = swap(h, /<meta property="og:type"[^>]*>/, type);
  h = swap(h, /<meta property="og:title"[^>]*>/, t);
  h = swap(h, /<meta property="og:description"[^>]*>/, d);
  h = swap(h, /<meta property="og:url"[^>]*>/, u);
  h = swap(h, /<meta property="og:image"[^>]*>/, i);
  h = swap(h, /<meta property="og:image:alt"[^>]*>/, t);
  h = swap(h, /<meta name="twitter:title"[^>]*>/, t);
  h = swap(h, /<meta name="twitter:description"[^>]*>/, d);
  h = swap(h, /<meta name="twitter:image"[^>]*>/, i);
  if (image !== DEFAULT_IMAGE) {
    // Cover size is unknown; drop the fixed 1200x630 size that belongs to the default image.
    h = h.replace(/\s*<meta property="og:image:(width|height)"[^>]*>/g, '');
  }
  h = withCanonical(h, url);
  const ld = '<script type="application/ld+json">' + JSON.stringify(jsonLd).replace(/</g, '\\u003c') + '</script>';
  h = h.replace('</head>', '    ' + ld + '\n  </head>');
  h = h.replace('<div id="root"></div>', '<div id="root">' + body + '</div>');
  return h;
}

const wrap = (inner) =>
  '<main style="max-width:720px;margin:48px auto;padding:0 20px;font-family:\'Hind Siliguri\',sans-serif;line-height:1.7">' +
  inner +
  '</main>';

async function seriesPage(id) {
  const [s] = await db('series?select=id,title,description,cover_image,categories(name)&published=eq.true&id=eq.' + id);
  if (!s) return null;
  const eps = await db(
    'episodes?select=id,title,duration,episode_number&published=eq.true&series_id=eq.' + id + '&order=episode_number.asc'
  );
  const url = SITE + '/series/' + s.id;
  const total = eps.reduce((a, e) => a + (Number(e.duration) || 0), 0);
  const desc = clip(s.description || s.title + ' — ' + SITE_NAME + '-এর একটি অডিও সিরিজ।');
  const list = eps
    .map((e) => '<li><a href="/episodes/' + e.id + '">' + esc(e.title) + '</a> · ' + minutes(e.duration) + '</li>')
    .join('');
  return {
    title: s.title + ' — ' + SITE_NAME,
    description: desc,
    url,
    image: coverUrl(s.cover_image),
    type: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'PodcastSeries',
      name: s.title,
      description: s.description || undefined,
      url,
      image: coverUrl(s.cover_image),
      inLanguage: 'bn',
      genre: s.categories?.name || undefined,
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE },
    },
    body: wrap(
      '<p><a href="/">' + SITE_NAME + '</a></p><h1>' + esc(s.title) + '</h1>' +
        (s.description ? '<p>' + esc(s.description) + '</p>' : '') +
        '<p>' + bnDigits(eps.length) + 'টি পর্ব · মোট ' + minutes(total) + '</p><ol>' + list + '</ol>'
    ),
  };
}

async function episodePage(id) {
  const [e] = await db(
    'episodes?select=id,title,description,duration,episode_number,series!inner(id,title,description,cover_image,published)&published=eq.true&series.published=eq.true&id=eq.' + id
  );
  if (!e) return null;
  const s = e.series;
  const url = SITE + '/episodes/' + e.id;
  const desc = clip(e.description || s.title + ' সিরিজের একটি পর্ব। ' + (s.description || ''));
  return {
    title: e.title + ' · ' + s.title + ' — ' + SITE_NAME,
    description: desc,
    url,
    image: coverUrl(s.cover_image),
    type: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'PodcastEpisode',
      name: e.title,
      description: e.description || undefined,
      url,
      image: coverUrl(s.cover_image),
      inLanguage: 'bn',
      episodeNumber: e.episode_number || undefined,
      timeRequired: 'PT' + Math.max(1, Math.round((Number(e.duration) || 0) / 60)) + 'M',
      partOfSeries: { '@type': 'PodcastSeries', name: s.title, url: SITE + '/series/' + s.id },
    },
    body: wrap(
      '<p><a href="/">' + SITE_NAME + '</a> › <a href="/series/' + s.id + '">' + esc(s.title) + '</a></p><h1>' +
        esc(e.title) + '</h1><p>' + esc(s.title) + ' সিরিজ · ' + minutes(e.duration) + '</p>' +
        (e.description ? '<p>' + esc(e.description) + '</p>' : '')
    ),
  };
}


// ---- sitemap (ported from api/sitemap.js) ----

const STATIC_PAGES = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/browse', priority: '0.8', changefreq: 'weekly' },
  { path: '/about', priority: '0.3', changefreq: 'yearly' },
  { path: '/privacy', priority: '0.2', changefreq: 'yearly' },
];

async function fetchRows(query) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

const day = (iso) => (iso ? String(iso).slice(0, 10) : undefined);

function urlTag({ loc, lastmod, changefreq, priority }) {
  return [
    '  <url>',
    `    <loc>${loc}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
    changefreq ? `    <changefreq>${changefreq}</changefreq>` : null,
    priority ? `    <priority>${priority}</priority>` : null,
    '  </url>',
  ]
    .filter(Boolean)
    .join('\n');
}


const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://*.supabase.co https://hidayah-audio-media.sadikislam2386.workers.dev; media-src 'self' blob: https://*.supabase.co https://hidayah-audio-media.sadikislam2386.workers.dev; connect-src 'self' https://cloudflareinsights.com https://*.supabase.co wss://*.supabase.co https://hidayah-audio-media.sadikislam2386.workers.dev; manifest-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), browsing-topics=()"
};

async function sitemapXml() {
  const [series, episodes] = await Promise.all([
    fetchRows('series?select=id,updated_at&published=eq.true&order=created_at.desc'),
    fetchRows('episodes?select=id,updated_at,series!inner(published)&published=eq.true&series.published=eq.true&order=created_at.desc'),
  ]);
  const urls = [
    ...STATIC_PAGES.map((p) => urlTag({ loc: SITE + p.path, changefreq: p.changefreq, priority: p.priority })),
    ...series.map((s) => urlTag({ loc: `${SITE}/series/${s.id}`, lastmod: day(s.updated_at), changefreq: 'weekly', priority: '0.9' })),
    ...episodes.map((e) => urlTag({ loc: `${SITE}/episodes/${e.id}`, lastmod: day(e.updated_at), changefreq: 'monthly', priority: '0.6' })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

function withHeaders(res, extra = {}) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// Small edge cache for server-rendered pages and the sitemap (like Vercel s-maxage).
async function cached(ctx, key, ttl, build) {
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await build();
  if (res && res.status === 200) {
    const store = new Response(res.clone().body, res);
    store.headers.set('Cache-Control', 'public, max-age=' + ttl);
    ctx.waitUntil(cache.put(key, store));
  }
  return res;
}

async function renderPage(env, url, kind, id) {
  const shellRes = await env.ASSETS.fetch(new Request(new URL('/', url)));
  if (!shellRes.ok) return new Response('Temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const shell = await shellRes.text();
  let page = null;
  try {
    if (UUID.test(id)) page = kind === 'series' ? await seriesPage(id) : await episodePage(id);
  } catch (err) {
    page = null;
  }
  return new Response(page ? setMeta(shell, page) : shell, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Page-Render': page ? 'hit' : 'shell' },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (p === '/sitemap.xml') {
        try {
          const res = await cached(ctx, new Request(url.origin + '/sitemap.xml'), 3600, async () =>
            new Response(await sitemapXml(), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } }));
          return withHeaders(res, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
        } catch (err) {
          return withHeaders(new Response('Sitemap temporarily unavailable', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }), { 'Cache-Control': 'no-store' });
        }
      }
      const m = p.match(/^\/(series|episodes|episode)\/([^/]+)\/?$/);
      if (m) {
        const kind = m[1] === 'series' ? 'series' : 'episode';
        const id = decodeURIComponent(m[2]);
        const key = new Request(url.origin + '/__page/' + kind + '/' + id);
        const res = UUID.test(id)
          ? await cached(ctx, key, 600, () => renderPage(env, url, kind, id))
          : await renderPage(env, url, kind, id);
        return withHeaders(res, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
      }
      // Public static routes (same set as the sitemap): serve the SPA shell
      // with this route's own canonical + og:url. Admin/search/favorites and
      // unknown routes get no canonical.
      const cleanPath = p.length > 1 ? p.replace(/\/+$/, '') : p;
      if (STATIC_PAGES.some((s) => s.path === cleanPath)) {
        const shellRes = await env.ASSETS.fetch(new Request(new URL('/', url)));
        if (shellRes.ok) {
          const canonical = SITE + cleanPath;
          let html = withCanonical(await shellRes.text(), canonical);
          html = html.replace(/<meta property="og:url"[^>]*>/, (m) =>
            m.replace(/content="[^"]*"/, 'content="' + esc(canonical) + '"'));
          return withHeaders(
            new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
            { 'Cache-Control': 'public, max-age=0, must-revalidate' }
          );
        }
      }
    }
    const res = await env.ASSETS.fetch(request);
    let cc = 'public, max-age=0, must-revalidate';
    if (p.startsWith('/assets/') && res.status === 200) cc = 'public, max-age=31536000, immutable';
    const extra = { 'Cache-Control': cc };
    if (p === '/manifest.webmanifest') extra['Content-Type'] = 'application/manifest+json; charset=utf-8';
    return withHeaders(res, extra);
  },
};
