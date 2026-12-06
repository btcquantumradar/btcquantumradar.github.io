import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { threatDetail } from '../scripts/threat.mjs';
import { sourceLinks } from '../scripts/threat-sources.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('../content/threat.json');
const directories = new URL('../i18n/', import.meta.url);
for (const file of readdirSync(directories)) {
  const t = read(`../i18n/${file}`);
  test(`${t.htmlLang}: vendor measurements and third-party coverage are separate links`, () => {
    const html = threatDetail(t, data, 0);
    for (const [key, domain, publisher] of [
      ['hardware', 'www.ibm.com', 'Quantum Unzipped'],
      ['logical', 'www.quantinuum.com', 'Quantum Unzipped'],
      ['error', 'www.quantinuum.com', 'ForkLog'],
    ]) {
      const citation = data.dimensions[key].sources[0];
      const [official, secondary] = sourceLinks(key, citation, t.htmlLang);
      assert.equal(new URL(official.url).hostname, domain);
      assert.equal(secondary.url, citation.url);
      assert.ok(secondary.label.endsWith(publisher));
      for (const { url, label } of [official, secondary]) {
        assert.ok(label && html.includes(`<a href="${url}">${label}</a>`));
      }
      assert.ok(!html.includes(`>${citation.label}</a>`));
    }
  });
}

test('an unreviewed citation does not inherit an old announcement', () => {
  const citation = { ...data.dimensions.logical.sources[0], date: '2027-01' };
  assert.deepEqual(sourceLinks('logical', citation, 'en'), [citation]);
});
