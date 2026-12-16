// Submit every page in the blog sitemap to IndexNow (Bing, Yandex, Seznam,
// Naver). Run after the GitHub Pages deploy: the key file must be live first.
//   node scripts/indexnow.mjs            submit all sitemap URLs
//   node scripts/indexnow.mjs --dry-run  list them, send nothing
const HOST = 'listings-api.github.io';
const ORIGIN = `https://${HOST}`;
const KEY = 'e3bf876bc53e70e4f3bb30c343bf3c07';
const KEY_LOCATION = `${ORIGIN}/${KEY}.txt`;
const SITEMAP_INDEX = `${ORIGIN}/sitemap-index.xml`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const dryRun = process.argv.includes('--dry-run');

const log = (msg) => console.log(`[indexnow] ${new Date().toISOString()} ${msg}`);
const fail = (msg) => { console.error(`[indexnow] ERROR ${msg}`); process.exit(1); };
const get = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) fail(`GET ${url} returned ${res.status}`);
  return res.text();
};
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

// sitemap-index.xml lists sitemap files; each lists page URLs.
const sitemaps = locs(await get(`${SITEMAP_INDEX}?cb=${Date.now()}`));
if (!sitemaps.length) fail('sitemap index has no <loc> entries');
const urls = [];
for (const s of sitemaps) urls.push(...locs(await get(s)));
const urlList = [...new Set(urls)].filter((u) => new URL(u).host === HOST);
if (!urlList.length) fail('no page URLs found in the sitemaps');
log(`${urlList.length} URLs from ${sitemaps.length} sitemap file(s)`);
for (const u of urlList) log(`  ${u}`);
if (dryRun) { log('dry run: nothing sent'); process.exit(0); }

const keyBody = (await get(`${KEY_LOCATION}?cb=${Date.now()}`)).trim();
if (keyBody !== KEY) fail(`key file at ${KEY_LOCATION} does not match; deploy first`);
log('key file is live');

const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList }),
  signal: AbortSignal.timeout(20_000),
});
log(`IndexNow response: ${res.status} ${res.statusText}`);
if (res.status !== 200 && res.status !== 202) fail(await res.text());
log('accepted');
