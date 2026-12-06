import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const locales = readdirSync(new URL('../i18n/', import.meta.url)).map((f) => JSON.parse(read('i18n/' + f)));
const news = JSON.parse(read('content/news.json')).items;
const sorted = [...news].sort((a, b) => b.date.localeCompare(a.date));
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

test('news data is complete and sorted by date', () => {
  assert.ok(news.length > 0);
  for (const item of news) {
    assert.match(item.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(item.source.trim());
    for (const t of locales) assert.ok(item.text[t.lang]?.trim(), `${t.lang} ${item.date}`);
  }
  for (let i = 1; i < sorted.length; i += 1) assert.ok(sorted[i - 1].date >= sorted[i].date);
});

for (const t of locales) {
  test(`${t.lang}: news feed shows the latest three and hides the rest`, () => {
    const html = read(t.path + 'index.html');
    const section = html.match(/<section class="news"[\s\S]*?<\/section>/)[0];
    assert.ok(section.includes(escape(t.news.title)));
    assert.ok(section.includes(escape(t.news.sub)));

    const root = '../'.repeat(t.path.split('/').filter(Boolean).length);
    const items = [...section.matchAll(/<li class="news-item"([^>]*)>([\s\S]*?)<\/li>/g)];
    assert.equal(items.length, news.length);
    const firstList = section.match(/<ol class="news-list">([\s\S]*?)<\/ol>/)[1];
    assert.equal((firstList.match(/class="news-item"/g) || []).length, Math.min(3, news.length));

    items.forEach(([, attrs, body], i) => {
      const item = sorted[i];
      assert.ok(body.includes(escape(item.text[t.lang])), `${t.lang} ${item.date}`);
      assert.ok(body.includes(`datetime="${item.date}"`));
      assert.ok(body.includes('data-news-date'));
      assert.ok(body.includes('data-news-age hidden'));
      if (item.avatar) {
        assert.ok(body.includes(`src="${root}${item.avatar}"`));
      } else {
        assert.ok(body.includes(`class="news-avatar" aria-hidden="true">${escape(item.source[0])}<`));
      }
      if (!item.url) return;
      assert.match(body, /<div class="news-meta">[^\n]*<\/time><a class="news-link"[^\n]*<\/a><\/div>/);
      if (!item.url.startsWith('https://')) {
        assert.ok(body.includes(`href="${item.url.startsWith('/') ? root + t.path + item.url.slice(1) : item.url}"`));
        assert.ok(body.includes(escape(t.news.detail)));
        assert.ok(!body.includes('target="_blank"'));
      } else {
        assert.ok(body.includes('target="_blank" rel="noopener"'));
        assert.ok(body.includes(escape(t.news.read.replace('{source}', item.source))));
      }
      assert.ok(!attrs.includes('hidden'));
    });

    if (news.length > 3) {
      assert.match(section, /<details class="news-more"><summary/);
      assert.ok(section.includes(escape(t.news.show_all.replace('{n}', news.length))));
      assert.ok(section.includes(escape(t.news.show_less)));
      assert.match(section, /<ol class="news-list" start="4">/);
    } else assert.ok(!section.includes('<details'));
  });
}

test('news assets are linked from pages at any depth', () => {
  assert.ok(read('index.html').includes('src="assets/js/news.js"'));
  assert.ok(read('zh/ethereum-quantum-risk/index.html').includes('src="../../assets/js/news.js"'));
  const css = read('assets/style.css');
  for (const rule of ['.news-more[open]', '.news-avatar', '.news-bubble::before', '.news-age']) {
    assert.ok(css.includes(rule), rule);
  }
});
