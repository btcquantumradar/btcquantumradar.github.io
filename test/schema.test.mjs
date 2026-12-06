import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const dashboards = read('sitemap-dashboard.xml'), guides = read('sitemap-topics.xml');
const locales = readdirSync(new URL('../i18n/', import.meta.url)).map(f => JSON.parse(read('i18n/' + f)));
const topics = JSON.parse(read('content/topics.json'));
const base = 'https://btcquantumradar.com/';
for (const t of locales) for (const topic of ['', 'ethereum', 'solana', 'taproot']) {
  const suffix = topic ? `${topic}-quantum-risk/` : '';
  test(`${t.lang}/${topic}: page agrees with schema, alternates and sitemap`, () => {
    const html = read(t.path + suffix + 'index.html');
    const head = html.split('</head>')[0];
    const canonical = base + t.path + suffix;
    assert.ok(head.includes(`<link rel="canonical" href="${canonical}"`));
    assert.equal((head.match(/hreflang=/g) || []).length, 8);
    for (const l of [...locales, {htmlLang: 'x-default', path: ''}]) {
      assert.ok(head.includes(`hreflang="${l.htmlLang}" href="${base}${l.path}${suffix}"`));
    }
    if (topic) {
      const copy = topics[t.lang][topic];
      const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
      for (const key of ['title','description','h1','hint','explanation']) assert.ok(html.includes(escape(copy[key])), key);
      assert.ok(read(t.path + 'index.html').includes(`href="/${t.path}${suffix}"`));
    }
    assert.ok(html.includes('id="form"'));
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'];
    const page = graph.find(e => e['@type'] === 'WebPage');
    assert.equal(page.url, html.match(/<link rel="canonical" href="([^"]+)"/)[1]);
    assert.equal(page.inLanguage, t.htmlLang);
    const snapshot = html.match(/data-asof="([^"]+)"/)[1];
    const source = html.match(/class="fine dash-source">(.*?)<\/p>/)[1];
    assert.match(source, /href="https:\/\/bitcoinyears\.com\/" target="_blank" rel="noopener">Bitcoin Years/);
    assert.ok(source.includes('from Bitview data') && source.includes(t.dash.source_short));
    assert.ok(source.includes(`<time datetime="${snapshot}">${snapshot}</time>`));
    assert.ok(!html.includes('data-citation'));
    assert.equal(page.dateModified, [t.contentModified, snapshot].sort().at(-1));
    const url = (topic ? guides : dashboards).split('<url>').find(s => s.includes(`<loc>${page.url}</loc>`));
    assert.ok(url.includes(`<lastmod>${page.dateModified}</lastmod>`));
    const faq = graph.find(e => e['@id'] === page.hasPart['@id']);
    const app = graph.find(e => e['@id'] === page.mainEntity['@id']);
    assert.ok(app['@type'].includes('SoftwareApplication'));
    assert.equal(app.operatingSystem, 'Any');
    assert.equal(app.applicationCategory, 'SecurityApplication');
    assert.equal(app.isAccessibleForFree, true);
    assert.equal(t.faq.items.length, 21);
    const section = html.match(/<section[^>]+id="faq"[\s\S]*?<\/section>/)[0];
    const entries = [...section.matchAll(/<details><summary>(.*?)<\/summary>([\s\S]*?)<\/details>/g)];
    assert.equal(entries.length, t.faq.items.length);
    assert.equal(faq.mainEntity.length, entries.length);
    const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
    entries.forEach(([, title, body], i) => {
      const {q, a} = t.faq.items[i];
      assert.equal(title, escape(q));
      assert.equal(faq.mainEntity[i].name, q);
      assert.equal(body.split('<figure')[0], faq.mainEntity[i].acceptedAnswer.text);
      for (const line of a.split('\n').filter(Boolean)) {
        const parts = line.startsWith('|') ? line.split('|').map(s => s.trim()).filter(Boolean) : [line.replace(/^- /,'')];
        for (const part of parts) assert.ok(body.includes(escape(part)));
      }
    });
    const chart = entries.find((_, i) => t.faq.items[i].exposureChart);
    assert.match(chart[2], /<figcaption>[^<]*2026-10-11/);
    assert.equal((chart[2].match(/<rect /g) || []).length, 6);
  });
}
