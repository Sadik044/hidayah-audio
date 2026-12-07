// Writes binary images into public/ from their base64 copies:
//   public/og-image.jpg            (social share image)
//   public/quran-rehal-banner.webp (home banner, WebP version of quran-rehal-banner.jpg)
//   public/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png (PWA / home-screen icons)
// The images are stored as text so they can be committed through text-only tooling.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const files = [
  ['og-image.jpg.b64', 'og-image.jpg'],
  ['quran-rehal-banner.webp.b64', 'quran-rehal-banner.webp'],
  ['icon-192.png.b64', 'icon-192.png'],
  ['icon-512.png.b64', 'icon-512.png'],
  ['icon-maskable-512.png.b64', 'icon-maskable-512.png'],
  ['apple-touch-icon.png.b64', 'apple-touch-icon.png'],
];
for (const [src, out] of files) {
  const b64 = readFileSync(join(here, src), 'utf8').replace(/\s+/g, '');
  writeFileSync(join(here, '..', 'public', out), Buffer.from(b64, 'base64'));
}
