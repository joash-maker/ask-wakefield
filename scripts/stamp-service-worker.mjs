import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const worker = new URL('sw.js', root);
const source = readFileSync(worker, 'utf8');
const marker = /aw-release-(?:unbuilt|[a-f0-9]{16})/g;
if ([...source.matchAll(marker)].length !== 1) throw new Error('Expected one service worker release marker');
const canonical = source.replace(marker, 'aw-release-unbuilt');
const hash = createHash('sha256').update(canonical).update(process.env.VERCEL_GIT_COMMIT_SHA || '');
for (const path of ['index.html', 'offline.html', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png', 'icons/apple-touch-icon.png']) {
  hash.update(readFileSync(new URL(path, root)));
}
writeFileSync(worker, canonical.replace('aw-release-unbuilt', 'aw-release-' + hash.digest('hex').slice(0, 16)));
