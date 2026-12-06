import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const text = path => readFileSync(new URL(path, root), 'utf8');

test('both templates load the local font sheet at the correct depth', () => {
  for (const [path, prefix] of [['template.html', '{{root}}'], ['404.template.html', '/']]) {
    const html = text(path);
    assert.ok(html.includes(`<link rel="stylesheet" href="${prefix}assets/fonts.css">`));
    assert.doesNotMatch(html, /fonts\.(?:googleapis|gstatic)\.com/);
  }
});

test('licensed local variable subsets cover Latin and Russian', () => {
  const css = text('assets/fonts.css');
  const subsets = [];
  for (const [face] of css.matchAll(/@font-face\s*\{[^}]+\}/g)) {
    assert.match(face, /font-weight: 400 700;/);
    assert.match(face, /font-display: swap;/);
    const [, path, family, subset] = face.match(/src: url\((fonts\/(\w+)\/(latin|cyrillic)\.woff2)\) format\('woff2'\)/);
    assert.match(face, subset === 'latin' ? /U\+0000-00FF/ : /U\+0400-045F/);
    const bytes = readFileSync(new URL(`assets/${path}`, root));
    assert.equal(bytes.toString('ascii', 0, 4), 'wOF2');
    assert.equal(bytes.readUInt32BE(8), bytes.length);
    assert.match(text(`assets/fonts/${family}/OFL.txt`), /SIL OPEN FONT LICENSE Version 1\.1/i);
    subsets.push(`${family}/${subset}`);
  }
  assert.deepEqual(subsets.sort(), ['fredoka/latin', 'inter/cyrillic', 'inter/latin', 'jetbrainsmono/cyrillic', 'jetbrainsmono/latin']);
});

test('CJK languages use distinct regional system font fallbacks', () => {
  const css = text('assets/style.css');
  for (const [lang, region] of [['zh-Hans', 'SC'], ['zh-Hant', 'TC'], ['ja', 'JP'], ['ko', 'KR']]) {
    assert.match(css, new RegExp(`html:lang\\(${lang}\\)\\s*\\{[^}]*--font-fallback:[^}]*Noto Sans CJK ${region}`));
  }
});
