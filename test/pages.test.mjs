/**
 * Generated-output checks. These read the committed HTML rather than the
 * templates, so a build that forgets to regenerate a page fails here.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const LOCALES = [
  ['index.html', 'English', '/'],
  ['zh/index.html', '简体中文', '/zh/'],
  ['zh-hant/index.html', '繁體中文', '/zh-hant/'],
  ['ja/index.html', '日本語', '/ja/'],
  ['ko/index.html', '한국어', '/ko/'],
  ['ru/index.html', 'Русский', '/ru/'],
  ['es/index.html', 'Español', '/es/'],
];

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

for (const [file, current] of LOCALES) {
  test(`footer language row is complete on ${file}`, async () => {
    const html = await read(file);
    const row = html.match(/<nav class="foot-lang"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(row, 'footer language nav is missing');

    const links = [...row[1].matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => ({
      href: m[1],
      name: m[2],
    }));
    const bold = [...row[1].matchAll(/<strong[^>]*>([^<]+)<\/strong>/g)].map((m) => m[1]);

    // Six links plus the current locale rendered as text.
    assert.equal(links.length, 6);
    assert.deepEqual(bold, [current]);
    assert.ok(
      !links.some((l) => l.name === current),
      'the current locale must not link to itself',
    );

    // Every other locale is reachable, in display order.
    const order = LOCALES.map((l) => l[1]).filter((n) => n !== current);
    assert.deepEqual(links.map((l) => l.name), order);

    const hrefs = new Set(links.map((l) => l.href));
    const others = LOCALES.filter((l) => l[1] !== current).map((l) => l[2]);
    assert.deepEqual([...hrefs].sort(), others.sort());
  });
}

test('llms.txt lists every locale page', async () => {
  const txt = await read('llms.txt');
  assert.match(txt, /^# BTC Quantum Radar/);
  for (const [, , path] of LOCALES) {
    assert.ok(txt.includes(`https://btcquantumradar.com${path}`), `llms.txt omits ${path}`);
  }
  // The snapshot date and the exposure figure come from the build, not a human.
  assert.match(txt, /Snapshot date: \d{4}-\d{2}-\d{2}/);
  assert.match(txt, /Bitcoin already exposed: [\d,]+ BTC/);
});

test('404.html is noindex and carries all seven locales', async () => {
  const html = await read('404.html');

  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.ok(!html.includes('rel="canonical"'), 'a 404 must not claim a canonical URL');

  const match = html.match(/<script type="application\/json" id="nf-i18n">([\s\S]*?)<\/script>/);
  assert.ok(match, 'the locale map is missing');

  const map = JSON.parse(match[1]);
  assert.deepEqual(Object.keys(map).sort(), ['en', 'es', 'ja', 'ko', 'ru', 'zh-Hans', 'zh-Hant'].sort());

  for (const [lang, entry] of Object.entries(map)) {
    for (const key of ['title', 'body', 'cta', 'method']) {
      assert.ok(entry.nf[key], `${lang}.nf.${key} is empty`);
    }
    // `path` is joined with a leading slash at runtime: '/' + 'zh/' === '/zh/'.
    assert.ok(!entry.path.startsWith('/'), `${lang}.path must not start with a slash`);
  }
  assert.equal(map['en'].path, '');
  assert.equal(map['zh-Hans'].path, 'zh/');

  // Absolute assets: GitHub Pages serves this body at whatever URL was asked.
  assert.match(html, /href="\/assets\/style\.css"/);
  assert.match(html, /src="\/assets\/logo\.svg"/);
  assert.ok(!html.includes('{{'), 'unresolved placeholder in 404.html');
});
