/**
 * The threat index is generated from content/threat.json. These checks read the
 * committed HTML, so a data change that was never rebuilt fails here.
 */

import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const locales = readdirSync(new URL('../i18n/', import.meta.url)).map((f) => JSON.parse(read('i18n/' + f)));
const data = JSON.parse(read('content/threat.json'));
const sitemap = read('sitemap-quantum-threat.xml');
const base = 'https://btcquantumradar.com/';
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const langs = ['en', 'es', 'ja', 'ko', 'ru', 'zh-Hans', 'zh-Hant'];
const date = /^\d{4}-\d{2}-\d{2}$/;
const translated = (field) => {
  for (const lang of langs) assert.ok(typeof field?.[lang] === 'string' && field[lang].trim(), lang);
};

test('v1.1 snapshot has five evidenced dimensions and seven translations', () => {
  assert.deepEqual(locales.map(t => t.lang).sort(), langs);
  assert.equal(data.version, '1.1');
  assert.match(data.asOf, date);
  assert.match(data.updatedAt, date);
  assert.ok(data.updatedAt >= data.asOf);
  assert.equal(data.level.scale, 10);
  for (const n of [data.level.current, data.level.previousQuarter, data.level.previousYear]) {
    assert.ok(Number.isInteger(n) && n >= 0 && n <= data.level.scale);
  }
  translated(data.level.label);
  translated(data.method.note);
  assert.equal(data.method.scoring, 'geometric_mean');
  assert.deepEqual(Object.keys(data.dimensions).sort(), ['demonstrated', 'error', 'hardware', 'logical', 'resource']);
  const dims = Object.values(data.dimensions);
  const mean = dims.reduce((product, dim) => product * dim.value, 1) ** (1 / dims.length);
  assert.equal(data.level.score, Number(mean.toFixed(1)));
  for (const dim of dims) {
    assert.ok(Number.isFinite(dim.value) && dim.value >= 0 && dim.value <= 100);
    assert.ok(dim.status && dim.confidence);
    assert.match(dim.updated, date);
    const m = dim.metric;
    for (const n of [m.current, m.target, m.gapOrders]) assert.ok(Number.isFinite(n));
    for (const field of [dim.name, dim.description, m.display, m.targetDisplay, m.unit, m.basis]) translated(field);
    for (const event of dim.events) translated(event.title);
    assert.ok(dim.sources.length && dim.sources.every(s => s.url.startsWith('https://') && s.label));
  }
  for (const entry of data.changelog) { translated(entry.change); translated(entry.reason); }
});

for (const t of locales) {
  const path = `${t.path}quantum-threat/`;

  test(`${t.lang}: threat page is static and cited`, () => {
    const html = read(`${path}index.html`);
    const head = html.split('</head>')[0];
    assert.ok(head.includes(`<link rel="canonical" href="${base}${path}"`));
    assert.equal((head.match(/hreflang=/g) || []).length, 8);
    assert.ok(head.includes('application/ld+json'));

    assert.ok(html.includes(escape(t.threat.title)));
    assert.ok(html.includes(`L${data.level.current}`));
    for (const field of [data.level.label, data.method.note]) assert.ok(html.includes(escape(field[t.lang])));
    assert.ok(html.includes(data.asOf) && html.includes(data.updatedAt));
    assert.ok(!html.includes('[object Object]'));
    assert.ok(html.includes('<details'));
    for (const dim of Object.values(data.dimensions)) {
      for (const field of [dim.name, dim.metric.display, dim.metric.targetDisplay, dim.metric.basis]) {
        assert.ok(html.includes(escape(field[t.lang])), field[t.lang]);
      }
      for (const source of dim.sources) assert.ok(html.includes(`href="${escape(source.url)}"`));
    }

    // The page presents the file as live data; no placeholder markings.
    assert.ok(!html.includes('threat-sample'), 'no sample badge on a live page');
    assert.ok(!html.includes('id="form"'), 'the threat page is not the checker');
  });

  test(`${t.lang}: homepage carries the level card beside the checker`, () => {
    const home = read(`${t.path}index.html`);
    assert.equal((home.match(/class="threat-card /g) || []).length, 1);
    assert.ok(home.includes(`href="/${path}"`));
    assert.ok(home.includes(escape(t.threat.cardLink)));
    assert.ok(home.includes(escape(data.level.label[t.lang])));
    // Checker first in the DOM; CSS puts the card first on a phone.
    assert.ok(home.indexOf('id="check"') < home.indexOf('class="threat-card '));

    for (const topic of ['ethereum', 'solana', 'taproot']) {
      const page = read(`${t.path}${topic}-quantum-risk/index.html`);
      assert.ok(!page.includes('class="threat-card '), `${t.lang}/${topic} should not repeat the card`);
    }
  });

  test(`${t.lang}: sitemap and llms.txt list the threat page`, () => {
    const url = sitemap.split('<url>').find((s) => s.includes(`<loc>${base}${path}</loc>`));
    assert.ok(url, 'sitemap entry');
    assert.ok(url.includes(`<lastmod>${[t.contentModified, data.updatedAt, read(t.path + 'index.html').match(/data-asof="([^"]+)"/)[1]].sort().at(-1)}</lastmod>`));
    assert.ok(url.includes(`hreflang="${t.htmlLang}" href="${base}${path}"`));
    const txt = read('llms.txt');
    assert.ok(txt.includes(`L${data.level.current} of ${data.level.scale}`));
    assert.ok(txt.includes(`${base}${path}`));
  });
}

test('the threat data file triggers a rebuild when it changes', () => {
  const workflow = read('.github/workflows/dashboard.yml');
  assert.ok(workflow.includes("'content/threat.json'"));
  assert.ok(workflow.includes("'scripts/threat.mjs'"));
});
