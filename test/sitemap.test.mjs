import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const locs = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

test('root index lists all three canonical root-level sitemaps; every page occurs once', () => {
  const site = 'https://btcquantumradar.com/';
  const sections = [['dashboard', 7, '1.0'], ['quantum-threat', 7, '0.9'], ['topics', 21, '0.8']];
  const files = sections.map(([name]) => `sitemap-${name}.xml`);
  assert.deepEqual(locs(read('sitemap.xml')), files.map(name => site + name));
  const found = new Set();
  sections.forEach(([, count, priority], i) => {
    const entries = [...read(files[i]).matchAll(/<url>([\s\S]*?)<\/url>/g)];
    assert.equal(entries.length, count);
    for (const [, entry] of entries) {
      const [url] = locs(entry);
      assert.ok(!found.has(url) && url.startsWith(site));
      found.add(url);
      assert.ok(entry.includes('<changefreq>daily</changefreq>'));
      assert.ok(entry.includes(`<priority>${priority}</priority>`));
      assert.equal((entry.match(/<xhtml:link /g) || []).length, 8);
    }
  });
});
