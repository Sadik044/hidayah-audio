// Writes public/og-image.jpg (social share image) from its base64 copy.
// The image is stored as text so it can be committed through text-only tooling.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const b64 = readFileSync(join(here, 'og-image.jpg.b64'), 'utf8').replace(/\s+/g, '');
writeFileSync(join(here, '..', 'public', 'og-image.jpg'), Buffer.from(b64, 'base64'));
