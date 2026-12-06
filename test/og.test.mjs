import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const base = 'https://btcquantumradar.com/';
const langs = ['en', 'es', 'ja', 'ko', 'ru', 'zh-Hans', 'zh-Hant'];

test('every homepage advertises its own 1200×630 social PNG', async () => {
  const template = await readFile(new URL('template.html', root), 'utf8');
  const tags = [...template.matchAll(/<meta (property|name)="((?:og|twitter):image[^"]*)" content="([^"]*)">/g)];
  const hashes = new Set();
  assert.deepEqual((await readdir(new URL('assets/og/', root))).sort(), langs.map(l => `${l}.png`));
  for (const lang of langs) {
    const locale = JSON.parse(await readFile(new URL(`i18n/${lang}.json`, root), 'utf8'));
    const url = `${base}assets/og/${lang}.png`;
    const alt = `${locale.brand} — ${locale.hero.tagline}`;
    const expected = {
      'og:image': url, 'og:image:type': 'image/png', 'og:image:width': '1200',
      'og:image:height': '630', 'og:image:alt': alt, 'twitter:image': url, 'twitter:image:alt': alt,
    };
    assert.deepEqual(tags.map(t => t[2]).sort(), Object.keys(expected).sort());
    for (const [, attr, key, source] of tags) {
      assert.equal(attr, key.startsWith('og:') ? 'property' : 'name');
      const value = source.replace(/{{([^}]+)}}/g, (_, k) => k === 'site.base' ? base : k.split('.').reduce((v, p) => v[p], locale));
      assert.equal(value, expected[key], `${lang}: ${key}`);
    }
    const png = await readFile(new URL(`assets/og/${lang}.png`, root));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert.equal(png.subarray(-8, -4).toString(), 'IEND');
    hashes.add(createHash('sha256').update(png).digest('hex'));
  }
  assert.equal(hashes.size, langs.length, 'cards must not be copies of one shared PNG');
});
