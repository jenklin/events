// Run: npx tsx creator-portal/lib/cloudflareImageUrl.test.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHmac } from 'node:crypto';
import { cloudflareImageUrl, PHOTO_LINK_TTL_S } from './cloudflareImageUrl';
import { providerUrl } from './galleryLayer';

let failed = 0;
const ok = (c: boolean, m: string) => { if (!c) { failed++; console.error('FAIL', m); } };
const now = 1_700_000_000_000;
const url = new URL(cloudflareImageUrl('HASH', 'img', { key: 'k', now }));
ok(url.searchParams.get('exp') === String(1_700_000_000 + PHOTO_LINK_TTL_S), 'expires');
ok(url.searchParams.get('sig') === createHmac('sha256', 'k').update(`/HASH/img/public?exp=${url.searchParams.get('exp')}`).digest('hex'), 'signature over path and query');
ok([...url.searchParams.keys()].join() === 'exp,sig', 'nothing unsigned in the query');
ok(cloudflareImageUrl('HASH', 'img') === 'https://imagedelivery.net/HASH/img/public', 'no key, no signature');
const row = { id: '1', album_id: 'a', type: 'image', provider_id: 'img' };
const signed = providerUrl(row, 'HASH', 'k');
ok(signed.ok && signed.ttl_s === PHOTO_LINK_TTL_S && signed.url.includes('&sig='), 'the layer signs and says how long it lasts');
const plain = providerUrl(row, 'HASH');
ok(plain.ok && plain.ttl_s === undefined, 'unsigned layer link states no expiry');
const body = (p: string) => { const s = readFileSync(resolve(__dirname, p), 'utf8'); return s.slice(s.indexOf('import crypto')); };
ok(body('./cloudflareImageUrl.ts') === body('../../gallery/src/lib/cloudflareSignedUrls.ts'), 'both apps sign the same way');
console.log(failed ? `${failed} failed` : 'cloudflareImageUrl: all passed');
process.exit(failed ? 1 : 0);
