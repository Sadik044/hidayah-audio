// Dynamic sitemap for Google: lists every published series and episode.
// Served at /sitemap.xml (see vercel.json). Reads only public, published rows.
const SITE = 'https://hidayah-audio.vercel.app';
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://ekfkudfssepfipqtmgyq.supabase.co';
// Publishable (read-only, public) key — the same one shipped in the site bundle.
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_XP7MwlbjWxvZgUacuFXNgA_Bhqf6_9j';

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

export default async function handler(req, res) {
  try {
    const [series, episodes] = await Promise.all([
      fetchRows('series?select=id,updated_at&published=eq.true&order=created_at.desc'),
      fetchRows(
        'episodes?select=id,updated_at,series!inner(published)&published=eq.true&series.published=eq.true&order=created_at.desc'
      ),
    ]);

    const urls = [
      ...STATIC_PAGES.map((p) => urlTag({ loc: SITE + p.path, changefreq: p.changefreq, priority: p.priority })),
      ...series.map((s) =>
        urlTag({ loc: `${SITE}/series/${s.id}`, lastmod: day(s.updated_at), changefreq: 'weekly', priority: '0.9' })
      ),
      ...episodes.map((e) =>
        urlTag({ loc: `${SITE}/episodes/${e.id}`, lastmod: day(e.updated_at), changefreq: 'monthly', priority: '0.6' })
      ),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).send(xml);
  } catch (err) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).send('Sitemap temporarily unavailable');
  }
}
