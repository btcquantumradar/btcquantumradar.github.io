#!/usr/bin/env node
/**
 * Builds every locale's static page from template.html + i18n/*.json, and bakes
 * the BTC exposure dashboard into each one.
 *
 * Static numbers are readable without JavaScript.
 *
 *   node scripts/build.mjs            # write all pages
 *   node scripts/build.mjs --check    # exit 1 if any page is stale
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DIMENSIONS, threatCard, threatDetail, threatMeta } from './threat.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const I18N_DIR = join(ROOT, 'i18n');
const TEMPLATE = join(ROOT, 'template.html');
const THREAT_TEMPLATE = join(ROOT, 'threat.template.html');
const THREAT_PATH = 'quantum-threat/';
const TOPIC_EXAMPLES = {
  ethereum: 'eth:0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
  solana: 'sol:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  taproot: 'btc:bc1pn7dxdhk8sts6kva90usdy3lhlsukarlt7hk4qqnqpmvzmj3ykt7qgfqxc6',
};
const TOPICS = Object.keys(TOPIC_EXAMPLES);
const topicPath = (locale, key) => `${locale.homePath}${key}-quantum-risk/`;

const SITE = 'https://btcquantumradar.com';
const SOURCE = 'https://bitcoinyears.com/data/quantum/daily.json';

const CREDIT = 'Bitcoin Years, from Bitview data';
const PUBLISHER = 'https://bitcoinyears.com/';

/* Shared chrome, so the homepage and 404.html cannot drift apart. */
const PARTIALS = join(ROOT, 'partials');
let HEADER_TPL = '';
let FOOTER_TPL = '';

/** Fixed display order for the language switcher and hreflang block. */
const ORDER = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'ru', 'es'];

/** Row order and severity class for the static risk table. */
const TABLE_ROWS = [
  ['p2pk', 'always'],
  ['p2ms', 'always'],
  ['p2tr', 'always'],
  ['p2pkh', 'reuse'],
  ['p2wpkh', 'reuse'],
  ['p2sh', 'reuse'],
  ['p2wsh', 'reuse'],
  ['eoa', 'eoa'],
  ['contract', 'na'],
  ['sol_eoa', 'always'],
  ['sol_pda', 'na'],
];

/** Keys the browser needs at runtime (results rendering). */
const CLIENT_KEYS = ['status', 'result', 'column', 'types', 'labels', 'tool', 'age', 'errors'];

const num = (n, digits = 0) =>
  n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

const signed = (n) => `${n >= 0 ? '+' : '−'}${num(Math.abs(n))}`;

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.json();
}

/* ------------------------------------------------------------------ *
 * Dashboard
 * ------------------------------------------------------------------ */

async function loadSeries() {
  const data = await getJson(SOURCE);
  const { start, end, exposed, addresses, supply } = data;
  const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (![start, end].every(date => /^\d{4}-\d{2}-\d{2}$/.test(date)) || !Number.isInteger(days) || days < 8) {
    throw new Error('Invalid Bitcoin Years date range');
  }
  function value(series, ago = 0) {
    const n = series?.[days - 1 - ago];
    if (!Array.isArray(series) || series.length !== days || !Number.isSafeInteger(n) || n < 0) {
      throw new Error('Incomplete Bitcoin Years daily series');
    }
    return n;
  }
  // Match the six exposure categories in the publisher's headline total.
  const structural = ['p2pk', 'p2tr'];
  const operational = ['p2pkh', 'p2sh', 'p2wpkh', 'p2wsh'];
  const types = [...structural, ...operational];
  const sum = (keys, source, ago = 0) => keys.reduce((acc, key) => acc + value(source[key], ago), 0);
  const total = sum(types, exposed);
  const circulating = value(supply);
  if (!circulating || total > circulating) throw new Error('Invalid Bitcoin Years exposure share');
  return { asOf: end, total, supply: circulating, share: total / circulating * 100,
    delta: total - sum(types, exposed, 7), addresses: sum(types, addresses),
    groups: { always_kind: sum(structural, exposed), reuse_kind: sum(operational, exposed) } };
}

// Coinbase Exchange BTC-USD daily candle, UTC close; never presented as a live quote.
const referenceQuote = { usd: 59_938.80, date: '2026-11-29' };

function dashBlock(s, t) {
  const d = t.dash;
  const n = (value, options = {}) => new Intl.NumberFormat(t.htmlLang, options).format(value);
  const dollars = (value, compact = false) => n(value, { style: 'currency', currency: 'USD',
    ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 2 }) });
  const legend = Object.entries(s.groups).filter(([, amount]) => amount > 0).map(([key, amount]) => {
    const pct = amount / s.total;
    return `<li><span>${esc(d[key])}</span><span class="legend-value">${n(Math.round(amount))} BTC · ${n(pct, {style:'percent', maximumFractionDigits:1})}</span>
      <span class="reason-track" aria-hidden="true"><i style="width:${(100 * pct).toFixed(3)}%"></i></span></li>`;
  }).join('');
  const card = (label, value, note = '') => `<div class="stat"><p class="eyebrow">${esc(label)}</p><p class="stat-value">${value}</p>${note ? `<p class="stat-sub">${note}</p>` : ''}</div>`;
  return `<div class="dash">
      <div class="dash-headline">
        <p class="eyebrow">${esc(d.total_eyebrow)}</p>
        <div class="headline-row">
          <div class="headline-badge"><span class="headline-usd" data-btc="${s.total}">≈ ${dollars(s.total * referenceQuote.usd, true)}</span></div>
          <div class="plea" hidden data-error="${esc(t.dash.plea_error)}">
            <button type="button" class="btn plea-btn" disabled><span aria-hidden="true">🙏</span> ${esc(t.dash.plea)} · <span data-count aria-live="polite" aria-atomic="true">—</span></button>
            <small role="status" aria-live="polite"></small>
          </div>
        </div>
        <p class="headline-formula">${n(Math.round(s.total))} BTC × <b data-unit-price>${dollars(referenceQuote.usd)}</b> <small data-quote-label data-market="${esc(d.market_price)}">(${esc(d.price_reference)} · ${referenceQuote.date})</small></p>
        <p class="headline-sub" data-asof="${s.asOf}" data-stale="${esc(d.stale)}">${esc(d.snapshot)} ${s.asOf} · ${esc(d.weekly)} <b>${signed(s.delta)} BTC</b></p>
      </div>
      <div class="stats">${card(d.btc_count, n(Math.round(s.total)) + ' BTC')}${card(d.pct, n(s.share / 100, {style:'percent', maximumFractionDigits:1}))}${card(d.address_count, n(s.addresses))}</div>
      <div class="composition"><p class="eyebrow">${esc(d.composition)}</p><ul class="reason-list">${legend}</ul><p class="fine">${esc(d.always_note)}</p></div>
      <p class="fine dash-source"><span class="source-full">${esc(d.source)} · </span><span class="source-short">${esc(d.source_short)} </span><a href="${PUBLISHER}" target="_blank" rel="noopener">Bitcoin Years<span class="source-full">, from Bitview data</span></a><span class="source-full"> · </span><span class="source-short">, </span><time datetime="${s.asOf}">${s.asOf}</time></p>
    </div>`;
}

/* ------------------------------------------------------------------ *
 * News
 * ------------------------------------------------------------------ */

/**
 * Renders the news feed. The first three items stay visible; the rest are
 * shipped hidden and revealed by assets/js/news.js, so a no-JS reader still
 * gets the default three. Items without an avatar fall back to the first
 * letter of the source name.
 */
function newsBlock(t, root, items) {
  const n = t.news;
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  if (!sorted.length) return `<p class="section-sub">${esc(n.empty)}</p>`;
  const dateFormat = new Intl.DateTimeFormat(t.htmlLang, {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
  const initial = (value) => Array.from(String(value).trim())[0] || '•';
  const cards = sorted.map((item) => {
    const avatar = item.avatar
      ? `<img src="${root}${esc(item.avatar)}" alt="" width="52" height="52" loading="lazy">`
      : `${esc(initial(item.source))}`;
    const external = /^https?:\/\//.test(item.url || '');
    const label = !external ? `${item.source} · ${n.detail}` : n.read.replace('{source}', item.source);
    const link = item.url
      ? `<a class="news-link" href="${esc(item.url.startsWith('/') ? root + t.path + item.url.slice(1) : item.url)}"${external ? ' target="_blank" rel="noopener"' : ''}>${esc(label)} <span aria-hidden="true">→</span></a>`
      : '';
    const date = new Date(`${item.date}T00:00:00Z`);
    return `<li class="news-item">
        <span class="news-avatar" aria-hidden="true">${avatar}</span>
        <article class="news-bubble brut rounded-2xl bg-card">
          <div class="news-meta"><span class="news-age" data-news-age hidden></span><time class="news-date" datetime="${item.date}" data-news-date>${esc(dateFormat.format(date))}</time>${link}</div>
          <p class="news-text">${esc(item.text[t.lang])}</p>
        </article>
      </li>`;
  });
  const more = cards.length > 3
    ? `<details class="news-more"><summary class="btn"><span class="news-closed-label">${esc(n.show_all.replace('{n}', cards.length))}</span><span class="news-open-label">${esc(n.show_less)}</span> <span class="news-chev" aria-hidden="true">↓</span></summary>
<ol class="news-list" start="4">${cards.slice(3).join('\n')}</ol></details>`
    : '';
  return `<ol class="news-list">${cards.slice(0, 3).join('\n')}</ol>${more}`;
}

/* ------------------------------------------------------------------ *
 * Page rendering
 * ------------------------------------------------------------------ */

function get(obj, path) {
  return path.split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), obj);
}

function hreflangBlock(locales) {
  const lines = locales.map(
    (l) => `<link rel="alternate" hreflang="${l.htmlLang}" href="${SITE}/${l.path}">`,
  );
  const xDefault = locales.find((l) => l.lang === 'en') || locales[0];
  lines.push(`<link rel="alternate" hreflang="x-default" href="${SITE}/${xDefault.path}">`);
  return lines.join('\n');
}

const CHECK_ICON =
  '<svg class="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

function langMenu(locales, current) {
  return locales
    .map((l) => {
      const active = l.lang === current.lang;
      const attrs = active ? ' class="is-current" aria-current="page"' : '';
      return `        <a href="/${l.path}" hreflang="${l.htmlLang}"${attrs}><span>${esc(l.name)}</span>${active ? CHECK_ICON : ''}</a>`;
    })
    .join('\n');
}

/**
 * The footer language row. Unlike the header menu this is not a popover: it is
 * a flat list of links, always visible at the bottom of the page, which is
 * where a reader who scrolled through the whole article looks for it. The
 * current locale is plain bold text, not a link back to itself.
 */
function footerLang(locales, current) {
  return locales
    .map((l) => {
      if (l.lang === current.lang) return `    <strong aria-current="page">${esc(l.name)}</strong>`;
      return `    <a href="/${l.path}" hreflang="${l.htmlLang}" lang="${l.htmlLang}">${esc(l.name)}</a>`;
    })
    .join('\n');
}

function typeTable(t) {
  return TABLE_ROWS.map(([key, cls]) => {
    const type = t.types[key];
    const row = t.method.rows[key];
    return `          <tr class="r-${cls}"><th scope="row"><span class="t-name">${esc(type.name)}</span><span class="t-full">${esc(type.full)}</span></th><td>${esc(row.when)}</td><td>${esc(row.how)}</td></tr>`;
  }).join('\n');
}

// Editorial changes and dashboard changes have independent, reproducible dates.
function pageModified(t, snapshot) {
  for (const date of [t.contentModified, snapshot]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error(`Invalid page date: ${date}`);
    }
  }
  return t.contentModified > snapshot ? t.contentModified : snapshot;
}

// A deliberately small block format. Translations cannot inject HTML or attributes.
function answerHTML(answer) {
  return answer.trim().split(/\n\s*\n/).map(block => {
    const lines = block.split('\n');
    if (lines.every(l => l.startsWith('- '))) return '<ul>' + lines.map(l => `<li>${esc(l.slice(2))}</li>`).join('') + '</ul>';
    if (!block.startsWith('|')) return `<p>${esc(block)}</p>`;
    const rows = lines.map(l => l.trim().slice(1, -1).split('|').map(s => esc(s.trim())));
    if (!lines.every(l => l.startsWith('|') && l.trimEnd().endsWith('|')) || rows.length < 2 || !rows.every(r => r.length === rows[0].length && r.every(Boolean))) throw new Error('Malformed FAQ table');
    const [head, ...body] = rows;
    return '<div class="faq-scroll"><table><thead><tr>' + head.map(s => `<th scope="col">${s}</th>`).join('') + '</tr></thead><tbody>' + body.map(([label, ...cells]) => `<tr><th scope="row">${label}</th>${cells.map(s => `<td>${s}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>';
  }).join('\n');
}

// Historical balances (rounded BTC), not the dashboard's latest snapshot.
const exposureOct11 = [['P2WPKH', 2081021], ['P2PK', 1714876], ['P2SH', 1193585], ['P2PKH', 1187424], ['P2WSH', 710566], ['P2TR', 217771]];
function exposureFigure(t, caption) {
  const max = exposureOct11[0][1];
  return `<figure class="faq-chart"><figcaption>${esc(caption)} · <a href="https://chainquery.com/reports/data/quantum_exposure.json">ChainQuery</a></figcaption><table><tbody>${exposureOct11.map(([type, n]) => {
    const value = new Intl.NumberFormat(t.htmlLang).format(n);
    return `<tr title="${type}: ${value} BTC"><th scope="row">${type}</th><td><svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none"><rect width="${100 * n / max}" height="8" rx="1"/></svg></td><td>${value} BTC</td></tr>`;
  }).join('')}</tbody></table></figure>`;
}

function pageSchema(t, modified) {
  const url = `${SITE}/${t.path}`;
  const appId = `${SITE}/#app`;
  const graph = [
    { '@type': 'WebPage', '@id': url + '#page', url, name: t.meta.title,
      description: t.meta.description, inLanguage: t.htmlLang, dateModified: modified,
      mainEntity: { '@id': appId }, hasPart: { '@id': url + '#faq' } },
    { '@type': ['SoftwareApplication', 'WebApplication'], '@id': appId, name: 'BTC Quantum Radar', url: SITE + '/',
      applicationCategory: 'SecurityApplication', operatingSystem: 'Any', isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    { '@type': 'FAQPage', '@id': url + '#faq', inLanguage: t.htmlLang, name: t.faq.title,
      mainEntity: t.faq.items.map(({ q, a }) => ({ '@type': 'Question', name: q,
        acceptedAnswer: { '@type': 'Answer', text: answerHTML(a) } })) },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
}

function topicLinks(t) {
  return `<nav class="topic-links foot-lang" aria-labelledby="topic-links-title"><strong id="topic-links-title">${esc(t.topics.linksTitle)}</strong>
${TOPICS.map(key => `<a href="/${topicPath(t, key)}"${key === t.topic ? ' aria-current="page"' : ''}>${esc(t.topics[key].link)}</a>`).join('\n')}
  </nav>`;
}

/** The threat page is its own document, so it gets its own WebPage node. */
function threatSchema(t, threat) {
  const modified = pageModified(t, threat.updatedAt);
  const url = `${SITE}/${t.path}`;
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': url + '#page', url, name: t.meta.title,
        description: t.meta.description, inLanguage: t.htmlLang, dateModified: modified,
        isPartOf: { '@id': SITE + '/#app' } },
      { '@type': ['SoftwareApplication', 'WebApplication'], '@id': SITE + '/#app',
        name: 'BTC Quantum Radar', url: SITE + '/', applicationCategory: 'SecurityApplication',
        operatingSystem: 'Any', isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    ],
  }).replaceAll('<', '\\u003c');
}

function renderThreatPage(tpl, t, group, threat, series) {
  const root = '../'.repeat(t.path.split('/').filter(Boolean).length);
  return resolve(tpl, t, {
    root, 'site.base': SITE + '/',
    'meta.title': esc(t.meta.title), 'meta.description': esc(t.meta.description),
    hreflang: hreflangBlock(group),
    HEADER: resolve(HEADER_TPL, t, { langmenu: langMenu(group, t), home: '/' + t.homePath, root }),
    FOOTER: resolve(FOOTER_TPL, t, { footerlang: footerLang(group, t), TOPIC_LINKS: topicLinks(t) }),
    SCHEMA: threatSchema(t, threat),
    THREAT: threatDetail(t, threat, series.total),
  });
}

/** Rejects a hand-edited or half-written JSON before it becomes a live figure. */
function validateThreat(d) {
  const check = (ok, field) => { if (!ok) throw new Error(`Invalid content/threat.json: ${field}`); };
  const date = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
  const period = s => typeof s === 'string' && (/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(s) || date(s));
  const number = (x, min, max = Infinity) => Number.isFinite(x) && x >= min && x <= max;
  const text = (obj, field) => {
    for (const lang of ORDER) check(typeof obj?.[lang] === 'string' && obj[lang].trim(), `${field}.${lang}`);
  };
  check(d.version === '1.1', 'version');
  check(date(d.asOf) && date(d.updatedAt) && d.updatedAt >= d.asOf, 'assessment/update dates');
  check(d.level?.scale === 10 && number(d.level.score, 0, 100), 'level.scale/score');
  for (const key of ['current', 'previousQuarter', 'previousYear']) {
    check(Number.isInteger(d.level[key]) && number(d.level[key], 0, d.level.scale), `level.${key}`);
  }
  text(d.level.label, 'level.label');
  check(d.method?.scoring === 'geometric_mean' && d.method.scaleType === 'log', 'method');
  text(d.method.note, 'method.note');
  check(Object.keys(d.dimensions ?? {}).length === DIMENSIONS.length, 'dimensions');
  for (const key of DIMENSIONS) {
    const dim = d.dimensions[key];
    check(dim && number(dim.value, 0, 100) && date(dim.updated), key);
    check(['verified', 'draft'].includes(dim.status) && ['high', 'medium', 'low'].includes(dim.confidence), `${key}.status/confidence`);
    text(dim.name, `${key}.name`);
    text(dim.description, `${key}.description`);
    for (const field of ['current', 'target', 'gapOrders']) check(number(dim.metric?.[field], 0), `${key}.metric.${field}`);
    for (const field of ['display', 'targetDisplay', 'unit', 'basis']) text(dim.metric[field], `${key}.metric.${field}`);
    check(Array.isArray(dim.history) && Array.isArray(dim.events), `${key}.history/events`);
    for (const h of dim.history) check(period(h.date) && number(h.value, 0, 100) && number(h.metric, 0), `${key}.history`);
    for (const e of dim.events) {
      check(period(e.date) && /^[+-]?\d+(\.\d+)?$/.test(e.delta), `${key}.events`);
      text(e.title, `${key}.events.title`);
    }
    check(Array.isArray(dim.sources) && dim.sources.length, `${key}.sources`);
    for (const s of dim.sources) {
      check(URL.canParse(s.url) && new URL(s.url).protocol === 'https:' && typeof s.label === 'string' && s.label.trim() && period(s.date), `${key}.sources`);
    }
  }
  check(Array.isArray(d.changelog), 'changelog');
  for (const entry of d.changelog) {
    check(date(entry.date) || /^\d{4}-(0[1-9]|1[0-2])$/.test(entry.date), 'changelog.date');
    text(entry.change, 'changelog.change');
    text(entry.reason, 'changelog.reason');
  }
}

function renderPage(tpl, t, locales, series, news, threat) {
  const root = '../'.repeat(t.path.split('/').filter(Boolean).length);
  const copy = t.topic && t.topics[t.topic];
  const withCard = !t.topic && threat;
  return resolve(tpl, t, {
    FAQ: t.faq.items.map(({ q, a, exposureChart }) => `<details><summary>${esc(q)}</summary>${answerHTML(a)}${exposureChart ? exposureFigure(t, exposureChart) : ''}</details>`).join('\n'),
    NEWS: newsBlock(t, root, news),
    THREAT_CARD: withCard ? threatCard(t, threat, `/${t.homePath}${THREAT_PATH}`) : '',
    CHECKER_CLASS: withCard ? 'checker-grid' : '',
    typetable: typeTable(t),
    bullets: t.method.bullets.map((b) => `      <li>${b}</li>`).join('\n'),
    todo: t.method.todo.map((b) => `      <li>${b}</li>`).join('\n'),
    DASH: dashBlock(series, t),
    root, 'site.base': SITE + '/',
    'meta.title': esc(t.meta.title), 'meta.description': esc(t.meta.description),
    heading: esc(copy ? copy.h1 : t.brand),
    inputHint: esc(copy ? copy.hint : t.tool.hint),
    hreflang: hreflangBlock(locales),
    HEADER: resolve(HEADER_TPL, t, { langmenu: langMenu(locales, t), home: '/' + t.homePath, root }),
    FOOTER: resolve(FOOTER_TPL, t, { footerlang: footerLang(locales, t), TOPIC_LINKS: topicLinks(t) }),
    SCHEMA: pageSchema(t, pageModified(t, series.asOf)),
    TOPIC_EXPLANATION: copy ? `<p class="section-sub">${esc(copy.explanation)}</p>` : '',
    inputPlaceholder: esc(TOPIC_EXAMPLES[t.topic] || t.tool.placeholder),
  });
}

/** Replaces `{{key}}` with a runtime variable first, then a locale string. */
function resolve(str, t, extra = {}) {
  return str.replace(/\{\{([\w.-]+)\}\}/g, (match, key) => {
    if (key in extra) return extra[key];
    const value = get(t, key);
    return value == null ? match : String(value);
  });
}

/**
 * GitHub Pages serves one 404.html for the whole site, at whatever path the
 * visitor asked for — so every link has to be absolute and there is only one
 * language in the HTML. The page ships in English and carries the other six
 * translations as JSON, which a small script swaps in by `navigator.language`.
 */
function render404(tpl, locales) {
  const en = locales.find((l) => l.lang === 'en');
  const map = Object.fromEntries(locales.map((l) => [l.lang, { path: l.path, nf: l.notfound }]));

  const vars = {
    htmlLang: en.htmlLang,
    root: '/',
    'site.base': SITE + '/',
    HEADER: resolve(HEADER_TPL, en, { langmenu: langMenu(locales, en), home: '/', root: '/' }),
    FOOTER: resolve(FOOTER_TPL, en, { footerlang: footerLang(locales, en), TOPIC_LINKS: '' }),
    MAP: JSON.stringify(map),
  };

  return resolve(tpl, en, vars);
}

/* ------------------------------------------------------------------ *
 * Sitemap
 * ------------------------------------------------------------------ */

function sitemapEntries(locales, asOf, priority) {
  const en = locales.find((l) => l.lang === 'en') || locales[0];

  const alternates =
    locales
      .map(
        (o) =>
          `    <xhtml:link rel="alternate" hreflang="${o.htmlLang}" href="${SITE}/${o.path}"/>`,
      )
      .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/${en.path}"/>`)
      .join('\n');

  return locales
    .map(
      (l) => `  <url>
    <loc>${SITE}/${l.path}</loc>
    <lastmod>${pageModified(l, asOf)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>${priority}</priority>
${alternates}
  </url>`,
    )
    .join('\n');

}

function sitemapXml(groups, asOf, priority) {
  const urls = groups.map(group => sitemapEntries(group, asOf, priority)).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

const robotsTxt = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`;

/* ------------------------------------------------------------------ *
 * llms.txt
 * ------------------------------------------------------------------ */

/**
 * A single markdown file that tells a language model what this site is, what
 * its verdicts mean, and which numbers are current. Generated from the same
 * data as the pages, so it can never drift from the dashboard.
 *
 * Deliberately English-only: it describes the site to a model, and the seven
 * human pages are already listed with their own descriptions.
 */
function llmsTxt(locales, s, topicGroups, threat, threatPages) {
  const pages = locales
    .map((l) => `- [${l.name}](${SITE}/${l.path}): ${l.meta.description}`)
    .join('\n');

  return `# BTC Quantum Radar

> Check whether a Bitcoin, Ethereum, BNB Smart Chain or Solana address has already revealed its
> public key on-chain, and is therefore exposed to a quantum attacker running
> Shor's algorithm.

BTC Quantum Radar is a free, open-source checker. Address checks require no
account and run in the visitor's browser against public nodes. Results are
never stored. A separate click counter receives no wallet addresses.

An address is quantum-vulnerable for exactly one reason: **its public key has
become public**. Balance, age and address novelty do not matter. Every check
answers one question — where is the public key right now.

- Site: ${SITE}/
- Source: https://github.com/btcquantumradar/btcquantumradar.github.io
- License: MIT
- Languages: ${locales.map((l) => l.name).join(', ')}

## How exposure happens, by chain

| Chain | Protection | Exposure trigger |
|---|---|---|
| Bitcoin | \`HASH160(public key)\` | the first spend of a prevout |
| Ethereum / BNB Smart Chain | \`keccak256(key)[12:]\` | the first outgoing transaction (\`nonce > 0\`) |
| Solana | none — the address *is* the key | account creation |

## Verdicts

- \`SAFE\` — the public key is still behind the hash layer.
- \`MEMPOOL\` — a spend is broadcast right now; roughly one block of exposure.
- \`EXPOSED\` — the public key is permanently committed on-chain.
- \`ALWAYS\` — exposed by construction (P2TR, P2PK, bare multisig, Solana EOA).
- \`NA\` — no private key to recover (contract account, program-derived address).
- \`EMPTY\` — the address never received funds.
- \`ERROR\` — the lookup failed.

## Current figures

- Snapshot date: ${s.asOf}
- Bitcoin already exposed: ${num(s.total, 0)} BTC (${s.share.toFixed(1)}% of the ${num(s.supply, 0)} BTC supply) sits in outputs whose public keys are already visible on-chain.
- Source of the figure: ${CREDIT} (${PUBLISHER}), ${SOURCE} — recomputed by a scheduled build, so the number on the site is the number in this file.

## Quantum threat index

- Current network level: L${threat.level.current} of ${threat.level.scale} (${threat.level.label.en}), assessed ${threat.asOf}; dataset updated ${threat.updatedAt}.
- Composite score: ${threat.level.score}/100, not a probability. ${threat.method.note.en}
- Dimensions: ${DIMENSIONS.map(key => threat.dimensions[key].name.en).join(', ')}.
- Data file: \`content/threat.json\`; the pages are rebuilt when it changes.
- Pages: ${threatPages.map((t) => `[${t.name}](${SITE}/${t.path})`).join(', ')}

## Reference facts

- Bitcoin P2TR (Taproot) outputs contain the tweaked public key directly, so they are exposed even if never spent.
- Bitcoin address reuse exposes the key from the first spend onward; a fresh P2WPKH address per transaction keeps it hashed.
- Solana has no hash layer: an on-curve account address *is* the Ed25519 public key, so every such account is already exposed.
- A derived Solana token account (ATA) has no key of its own, but its tokens are controlled by an on-curve wallet, so it inherits that wallet's exposure.
- The verdict is a **lower bound**. It cannot see off-chain signature leaks (published \`personal_sign\`, EIP-712 signatures, shared PSBTs), cross-chain private-key reuse, or keys already broken but not yet spent.
- BIP-360 would add a new output type (discussed as P2QRH, currently specified as P2MR) that hides spending conditions; BIP-361 proposes a multi-year transition away from vulnerable outputs. Neither is an active rule.
- Early P2PK mining rewards, including coins widely attributed to Satoshi Nakamoto, have had their public keys on-chain since 2009–10.

## Pages

${pages}

## Topic checkers

${topicGroups.flatMap(group => group.map(t => `- [${t.topics[t.topic].link}](${SITE}/${t.path}) (${t.name})`)).join('\n')}

## Data sources

- Bitcoin: \`mempool.space/api\` (Esplora)
- Ethereum: \`ethereum-rpc.publicnode.com\`
- BNB Smart Chain: \`bsc-rpc.publicnode.com\` (use \`bnb:0x…\`; bare EVM addresses default to Ethereum)
- Solana: \`solana-rpc.publicnode.com\`
- Exposure dashboard: \`${SOURCE}\`

## Command line

The same engine runs offline from the repository:

\`\`\`
node bin/check.mjs 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa
node bin/check.mjs --json btc:bc1p... eth:0x... bnb:0x... sol:...
\`\`\`
`;
}

/* ------------------------------------------------------------------ *
 * Main
 * ------------------------------------------------------------------ */

async function main() {
  const check = process.argv.includes('--check');

  const files = (await readdir(I18N_DIR)).filter((f) => f.endsWith('.json'));
  const locales = [];
  for (const f of files) {
    locales.push(JSON.parse(await readFile(join(I18N_DIR, f), 'utf8')));
  }
  locales.sort((a, b) => ORDER.indexOf(a.lang) - ORDER.indexOf(b.lang));

  if (locales.length !== ORDER.length) {
    throw new Error(`expected ${ORDER.length} locales, found ${locales.length}: ${locales.map((l) => l.lang).join(', ')}`);
  }
  for (const lang of ORDER) {
    if (!locales.some((l) => l.lang === lang)) throw new Error(`missing locale: ${lang}`);
  }

  // Structural check: every locale must carry the same key set as English.
  const flatten = (o, prefix = '') =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? flatten(v, prefix + k + '.')
        : [prefix + k],
    );
  const enKeys = flatten(locales.find((l) => l.lang === 'en')).sort();
  for (const l of locales) {
    const keys = flatten(l).sort();
    const missing = enKeys.filter((k) => !keys.includes(k));
    const extra = keys.filter((k) => !enKeys.includes(k));
    if (missing.length || extra.length) {
      throw new Error(
        `${l.lang}: key mismatch\n  missing: ${missing.join(', ') || 'none'}\n  extra: ${extra.join(', ') || 'none'}`,
      );
    }
  }

  const tpl = await readFile(TEMPLATE, 'utf8');
  const tpl404 = await readFile(join(ROOT, '404.template.html'), 'utf8');
  const tplThreat = await readFile(THREAT_TEMPLATE, 'utf8');
  HEADER_TPL = (await readFile(join(PARTIALS, 'header.html'), 'utf8')).trimEnd();
  FOOTER_TPL = (await readFile(join(PARTIALS, 'footer.html'), 'utf8')).trimEnd();
  const series = await loadSeries();

  const topics = JSON.parse(await readFile(join(ROOT, 'content/topics.json'), 'utf8'));
  const news = JSON.parse(await readFile(join(ROOT, 'content/news.json'), 'utf8')).items;
  for (const item of news) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || Number.isNaN(Date.parse(`${item.date}T00:00:00Z`))) {
      throw new Error(`Invalid news date: ${item.date}`);
    }
    if (!item.source?.trim()) throw new Error(`News item ${item.date} has no source`);
    if (item.url && !/^(https:\/\/|#|\/)/.test(item.url)) throw new Error(`Invalid news URL: ${item.url}`);
    for (const lang of ORDER) {
      if (typeof item.text?.[lang] !== 'string' || !item.text[lang].trim()) {
        throw new Error(`Missing news text: ${lang} / ${item.date}`);
      }
    }
  }
  const threat = JSON.parse(await readFile(join(ROOT, 'content/threat.json'), 'utf8'));
  validateThreat(threat);
  const homes = locales.map(l => ({ ...l, homePath: l.path, topics: topics[l.lang] }));
  const threatPages = homes.map(l => {
    const t = { ...l, path: `${l.path}${THREAT_PATH}`, meta: threatMeta(l),
      contentModified: pageModified(l, [threat.updatedAt, series.asOf].sort().at(-1)) };
    if (!t.meta.title?.trim() || !t.meta.description?.trim()) throw new Error(`Missing ${l.lang} threat meta`);
    return t;
  });
  const groups = [homes, ...TOPICS.map(topic => homes.map(l => {
    const copy = l.topics?.[topic];
    for (const field of ['title', 'description', 'h1', 'hint', 'explanation', 'link']) {
      if (typeof copy?.[field] !== 'string' || !copy[field].trim()) throw new Error(`Missing ${l.lang}.${topic}.${field}`);
    }
    if (!l.topics.linksTitle?.trim()) throw new Error(`Missing ${l.lang}.linksTitle`);
    return { ...l, topic, path: topicPath(l, topic), meta: { title: copy.title, description: copy.description } };
  }))];
  const expected = groups.flatMap(group => group.map(t => ({
    file: join(ROOT, t.path, 'index.html'),
    label: `${t.path || './'}index.html`,
    html: renderPage(tpl, t, group, series, news, threat),
  })));
  expected.push(...threatPages.map(t => ({
    file: join(ROOT, t.path, 'index.html'),
    label: `${t.path}index.html`,
    html: renderThreatPage(tplThreat, t, threatPages, threat, series),
  })));
  // Keep child files at the site root so all language paths are in scope.
  const maps = [
    { name: 'sitemap-dashboard.xml', groups: [homes], priority: '1.0' },
    { name: 'sitemap-quantum-threat.xml', groups: [threatPages], priority: '0.9' },
    { name: 'sitemap-topics.xml', groups: groups.slice(1), priority: '0.8' },
  ];
  for (const map of maps) {
    expected.push({ file: join(ROOT, map.name), label: map.name, html: sitemapXml(map.groups, series.asOf, map.priority) });
  }
  const index = maps.map(map => `  <sitemap>\n    <loc>${SITE}/${map.name}</loc>\n  </sitemap>`).join('\n');
  expected.push({ file: join(ROOT, 'sitemap.xml'), label: 'sitemap.xml', html:
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${index}\n</sitemapindex>\n` });
  expected.push({ file: join(ROOT, 'robots.txt'), label: 'robots.txt', html: robotsTxt() });
  expected.push({ file: join(ROOT, 'llms.txt'), label: 'llms.txt', html: llmsTxt(locales, series, groups.slice(1), threat, threatPages) });
  expected.push({ file: join(ROOT, '404.html'), label: '404.html', html: render404(tpl404, locales) });

  let stale = 0;
  for (const item of expected) {
    if (check) {
      let current = '';
      try {
        current = await readFile(item.file, 'utf8');
      } catch {
        current = '';
      }
      if (current !== item.html) {
        console.error(`stale: ${item.label}`);
        stale += 1;
      }
      continue;
    }
    await mkdir(dirname(item.file), { recursive: true });
    await writeFile(item.file, item.html);
  }

  if (check) {
    if (stale) process.exit(1);
    console.log('all pages up to date');
    return;
  }

  // Client dictionary: one module per locale, so a page only downloads its own.
  const langDir = join(ROOT, 'assets/js/lang');
  await mkdir(langDir, { recursive: true });
  for (const t of locales) {
    const pick = {};
    for (const key of CLIENT_KEYS) pick[key] = t[key];
    await writeFile(
      join(langDir, `${t.lang}.js`),
      `// Generated by scripts/build.mjs — do not edit.\nexport const DICT = ${JSON.stringify(pick, null, 2)};\n`,
    );
  }

  console.log(
    `built ${groups.flat().length + threatPages.length} pages · ${num(series.total, 0)} BTC (${series.share.toFixed(1)}%) as of ${series.asOf}`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
