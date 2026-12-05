// Server-side page shell for series and episode URLs.
// Facebook/WhatsApp crawlers don't run JavaScript, so this function returns the
// normal app HTML with that page's own title, description, share image and a
// plain-text summary inside #root (React replaces it as soon as the app loads).
const SITE = 'https://hidayah-audio.vercel.app';
const SITE_NAME = 'হিদায়াহ অডিও';
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://ekfkudfssepfipqtmgyq.supabase.co';
// Publishable (read-only, public) key — the same one shipped in the site bundle.
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_XP7MwlbjWxvZgUacuFXNgA_Bhqf6_9j';
const DEFAULT_IMAGE = SITE + '/og-image.jpg';
const MEDIA = process.env.VITE_MEDIA_URL || 'https://hidayah-audio-media.sadikislam2386.workers.dev';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let shellCache = { html: null, at: 0 };

async function getShell(origin) {
  if (shellCache.html && Date.now() - shellCache.at < 5 * 60 * 1000) return shellCache.html;
  const r = await fetch(origin + '/index.html', { headers: { 'x-shell-fetch': '1' } });
  if (!r.ok) throw new Error('shell ' + r.status);
  const html = await r.text();
  if (!html.includes('id="root"')) throw new Error('shell invalid');
  shellCache = { html, at: Date.now() };
  return html;
}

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

export default async function handler(req, res) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = proto + '://' + req.headers.host;
  let shell;
  try {
    shell = await getShell(origin);
  } catch (err) {
    // Without the app shell we cannot render anything useful; let the browser retry.
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).send('Temporarily unavailable');
    return;
  }
  const kind = String(req.query.kind || '');
  const id = String(req.query.id || '');
  let page = null;
  try {
    if (UUID.test(id)) page = kind === 'series' ? await seriesPage(id) : kind === 'episode' ? await episodePage(id) : null;
  } catch (err) {
    page = null; // data problem: fall back to the plain app shell, the app handles it
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', page ? 'public, s-maxage=600, stale-while-revalidate=86400' : 'public, s-maxage=60');
  res.status(200).send(page ? setMeta(shell, page) : shell);
}
