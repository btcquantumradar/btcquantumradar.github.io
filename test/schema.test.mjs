import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const sitemap = read('sitemap.xml');
for (const file of readdirSync(new URL('../i18n/', import.meta.url))) {
  const t = JSON.parse(read('i18n/' + file));
  test(`${t.lang}: structured data agrees with visible FAQ, canonical and sitemap`, () => {
    const html = read(t.path + 'index.html');
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'];
    const page = graph.find(e => e['@type'] === 'WebPage');
    assert.equal(page.url, html.match(/<link rel="canonical" href="([^"]+)"/)[1]);
    assert.equal(page.inLanguage, t.htmlLang);
    const snapshot = html.match(/data-asof="([^"]+)"/)[1];
    assert.equal(page.dateModified, [t.contentModified, snapshot].sort().at(-1));
    const url = sitemap.split('<url>').find(s => s.includes(`<loc>${page.url}</loc>`));
    assert.ok(url.includes(`<lastmod>${page.dateModified}</lastmod>`));
    const faq = graph.find(e => e['@id'] === page.hasPart['@id']);
    assert.equal(t.faq.items.length, 13);
    const section = html.match(/<section[^>]+id="faq"[\s\S]*?<\/section>/)[0];
    const entries = [...section.matchAll(/<details><summary>(.*?)<\/summary>([\s\S]*?)<\/details>/g)];
    assert.equal(entries.length, 13);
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
    const comparison = entries.find((_, i) => t.faq.items[i].a.includes('\n|'));
    const chart = entries.find((_, i) => t.faq.items[i].exposureChart);
    assert.match(comparison[2], /<th scope="col">/);
    assert.match(chart[2], /<figcaption>[^<]*2026-10-11/);
    assert.equal((chart[2].match(/<rect /g) || []).length, 6);
  });
}
