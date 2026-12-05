# hidayah-audio-media (Cloudflare Worker)

Serves Hidayah Audio media from the private R2 bucket `hidayah-audio` (APAC).

- Live URL: https://hidayah-audio-media.sadikislam2386.workers.dev
- R2 keys: audio = same as `episodes.audio_path` (e.g. `episodes/123-name.mp3`); covers = `covers/` + `series.cover_image`.
- Bindings: `BUCKET` (R2 hidayah-audio), `SIGNING_KEY` (secret, HMAC for stream links),
  `SUPABASE_URL`, `SUPABASE_KEY` (publishable, read-only).
- Public read proxy: `GET|HEAD /db/rest/v1/<series|episodes|categories>?<postgrest query>` forwards to Supabase REST
  with the publishable key (read-only, 3 tables only, edge-cached 60 s). The site's `publicDb` (src/lib/publicDb.ts)
  uses it so listeners' browsers never call *.supabase.co (some BD mobile networks fail to reach it).
- Admin upload/delete check the caller's Supabase session with RPC `is_admin_aal2()`.
- Site uses it via `MEDIA_BASE_URL` (src/lib/supabase.ts, override with `VITE_MEDIA_URL`) and `MEDIA` in api/page.js.
- Rollback: the old Supabase edge function `get-audio-url` and the Supabase buckets are untouched;
  revert the commit that switched the site to this Worker.
- Deployed through the Cloudflare API (not GitHub Actions); this file is the source of truth.
