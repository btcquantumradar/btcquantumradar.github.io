/**
 * The quantum threat index: a homepage card and a standalone page.
 *
 * Numbers come from content/threat.json. They are deliberately kept out of this
 * file so a scheduled job can rewrite the JSON and rebuild the pages without
 * touching markup. Nothing here reads a clock: every date shown is the
 * dataset's own `asOf`, so a stale file cannot look fresher than it is.
 */

import { sourceLinks } from './threat-sources.mjs';

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Dimension order is fixed: it sets both the card order and the radar axes. */
export const DIMENSIONS = ['hardware', 'logical', 'error', 'resource', 'demonstrated'];

const BANDS = [
  { key: 'safe', max: 2 },
  { key: 'watch', max: 4 },
  { key: 'alert', max: 6 },
  { key: 'high', max: 8 },
  { key: 'critical', max: 10 },
];

const bandOf = (level) => BANDS.find((b) => level <= b.max).key;

/** A dimension's 0–100 score shares the level colours, one band per ten points. */
const bandOfScore = (score) => bandOf(Math.min(10, Math.floor(score / 10)));

const lvl = (n) => `L${n}`;

const fmt = (lang, value) => new Intl.NumberFormat(lang, { maximumSignificantDigits: 12 }).format(value);

function meter(level, label) {
  const cells = Array.from({ length: 10 }, (_, i) => {
    const tone = bandOf(i + 1);
    return `<i class="band-${tone}"${i < level ? '' : ' data-off="true"'}></i>`;
  }).join('');
  return `<div class="threat-meter" role="img" aria-label="${esc(label)}">${cells}</div>`;
}

/* ------------------------------------------------------------------ *
 * Homepage card
 * ------------------------------------------------------------------ */

/**
 * Sits beside the address checker on the homepage. It summarises the network
 * level only; an address's own verdict comes from the checker, so the two are
 * never mixed into one score.
 */
export function threatCard(t, data, href) {
  const c = t.threat;
  const band = bandOf(data.level.current);
  return `<aside class="threat-card brut rounded-2xl bg-card band-${band}" aria-labelledby="threat-card-title">
  <p class="eyebrow" id="threat-card-title">${esc(c.eyebrow)}</p>
  <div class="threat-card-head">
    <span class="threat-badge">${lvl(data.level.current)}</span>
    <span class="threat-card-name">${esc(data.level.label[t.htmlLang])}</span>
  </div>
  <p class="threat-card-score"><span class="threat-of">/ 10</span> · <time datetime="${esc(data.asOf)}">${esc(data.asOf)}</time></p>
  ${meter(data.level.current, `${lvl(data.level.current)} / 10`)}
  <p class="threat-card-copy">${esc(c.bands[band].copy)}</p>
  <a class="threat-card-link" href="${esc(href)}">${esc(c.cardLink)}&nbsp;<span aria-hidden="true">→</span></a>
</aside>`;
}

/* ------------------------------------------------------------------ *
 * Detail page
 * ------------------------------------------------------------------ */

const CENTER = { x: 150, y: 150 };
const RADIUS = 96;
/* Drawn bounds of the pentagon, plus room for the 2.5px stroke. */
const PAD = 8;
const VIEW_MIN = CENTER.x - RADIUS - PAD;
const VIEW_SIZE = (RADIUS + PAD) * 2;
const ANGLE = -90;
const STEP = 360 / DIMENSIONS.length;

const pointAt = (index, ratio) => {
  const a = ((ANGLE + index * STEP) * Math.PI) / 180;
  return [CENTER.x + Math.cos(a) * RADIUS * ratio, CENTER.y + Math.sin(a) * RADIUS * ratio];
};

const polygon = (ratio) =>
  DIMENSIONS.map((_, i) => pointAt(i, ratio).map((n) => n.toFixed(1)).join(',')).join(' ');

function radar(t, data) {
  const c = t.threat;
  const values = DIMENSIONS.map((key) => data.dimensions[key].value);
  const shape = values
    .map((value, i) => pointAt(i, value / 100).map((n) => n.toFixed(1)).join(','))
    .join(' ');
  const spokes = DIMENSIONS.map((_, i) => {
    const [x, y] = pointAt(i, 1);
    return `<line x1="${CENTER.x}" y1="${CENTER.y}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }).join('');
  const rings = [0.25, 0.5, 0.75, 1]
    .map((r) => `<polygon class="threat-ring" points="${polygon(r)}"/>`)
    .join('');
  const dots = values
    .map((value, i) => {
      const [x, y] = pointAt(i, value / 100);
      return `<circle class="threat-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"/>`;
    })
    .join('');
  const labels = DIMENSIONS.map((key) => {
    const d = data.dimensions[key];
    return `<li><b>${esc(d.name[t.htmlLang])}</b> <span>${d.value}/100</span></li>`;
  }).join('');

  return `<div class="threat-radar">
    <svg viewBox="${VIEW_MIN} ${VIEW_MIN} ${VIEW_SIZE} ${VIEW_SIZE}" aria-hidden="true" focusable="false">
      ${rings}${spokes}
      <polygon class="threat-shape" points="${shape}"/>
      ${dots}
    </svg>
    <ul class="threat-radar-labels">${labels}</ul>
  </div>`;
}

function bands(t, level) {
  const c = t.threat;
  const scale = Array.from({ length: 11 }, (_, i) =>
    `<li class="band-${bandOf(i)}"${i === level ? ' data-current="true"' : ''}><span>${i}</span></li>`).join('');
  const cards = BANDS.map(({ key }) => `<li class="threat-band band-${key}">
      <span class="threat-band-range">${esc(c.bands[key].range)}</span>
      <strong>${esc(c.bands[key].name)}</strong>
      <p>${esc(c.bands[key].copy)}</p>
    </li>`).join('');
  return `<section class="threat-section" id="levels" aria-labelledby="threat-levels-title">
    <h2 class="section-title" id="threat-levels-title">${esc(c.bandsTitle)}</h2>
    <p class="section-sub">${esc(c.bandsSub)}</p>
    <ol class="threat-scale">${scale}</ol>
    <ul class="threat-band-list">${cards}</ul>
  </section>`;
}

function facts(rows) {
  return `<dl class="threat-facts">${rows.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}

function dimensions(t, data) {
  const { threat: c, htmlLang: lang } = t;
  const u = c.ui;
  const cards = DIMENSIONS.map((key, i) => {
    const d = data.dimensions[key], m = d.metric;
    const events = d.events.map(e => `<p class="threat-event"><time>${esc(e.date)}</time> · ${esc(e.delta)}<br>${esc(e.title[lang])}</p>`).join('');
    const history = d.history.map(h => `<tr><th scope="row">${esc(h.date)}</th><td>${fmt(lang,h.metric)}</td><td>${h.value}</td></tr>`).join('');
    const links = d.sources.flatMap(s => sourceLinks(key, s, lang))
      .map(s => `<li><a href="${esc(s.url)}">${esc(s.label)}</a></li>`).join('');
    return `<li class="threat-dim band-${bandOfScore(d.value)}">
      <div class="threat-dim-head"><span class="eyebrow">0${i+1}</span><span class="threat-dim-tag">${esc(c.bands[bandOfScore(d.value)].name)}</span></div>
      <h3>${esc(d.name[lang])}</h3>
      <p class="threat-dim-value">${d.value}%</p>
      <div class="threat-dim-bar" aria-hidden="true"><i style="width:${d.value}%"></i></div>
      <p class="threat-dim-metric"><b>${esc(m.display[lang])} · ${esc(m.unit[lang])}</b></p>
      <p class="threat-dim-copy">${esc(d.description[lang])}</p>
      <details><summary>${esc(u.evidence)}</summary><p>${esc(u[d.status])} · ${esc(u[d.confidence])}</p>
      ${facts([[u.current,m.display[lang]],[u.target,m.targetDisplay[lang]]])}${events}<p>${esc(m.basis[lang])}</p>
      <table><thead><tr><th>${esc(u.date)}</th><th>${esc(u.measurement)}</th><th>${esc(u.points)}</th></tr></thead><tbody>${history}</tbody></table>
      <h4>${esc(c.sourcesTitle)}</h4><ul class="threat-sources">${links}</ul></details></li>`;
  }).join('');
  return `<section class="threat-section" id="dimensions" aria-labelledby="threat-dims-title">
    <h2 class="section-title" id="threat-dims-title">${esc(c.dimsTitle)}</h2>
    <ul class="threat-dim-list">${cards}
    <li class="threat-how"><h3>${esc(c.howTitle)}</h3><p>${esc(data.method.note[lang])}</p></li></ul>
  </section>`;
}

/** Page-level SEO fields. */
export function threatMeta(t) {
  return { title: t.threat.title, description: t.threat.description };
}

export function threatDetail(t, data, exposure) {
  const c = t.threat;
  const band = bandOf(data.level.current);
  const meaning = c.meaning.replace('{btc}', fmt(t.htmlLang, Math.round(exposure)));
  return `<section class="threat-hero">
    <p class="eyebrow">${esc(c.index)} · ${esc(c.ui.assessed)} <time datetime="${esc(data.asOf)}">${esc(data.asOf)}</time></p>
    <h1 class="hero-title">${esc(c.title)}</h1>
    <p class="hero-tagline">${esc(c.sub)}</p>
  </section>

  <section class="threat-main brut rounded-3xl bg-card band-${band}" aria-labelledby="threat-now-title">
    <div class="threat-readout">
      <p class="eyebrow" id="threat-now-title">${esc(c.levelLabel)}</p>
      <div class="threat-readout-head">
        <span class="threat-badge threat-badge-lg">${lvl(data.level.current)} <small>/ ${data.level.scale}</small></span>
        <span class="threat-readout-name">${esc(data.level.label[t.htmlLang])}</span>
      </div>
      ${facts([[c.ui.score, `${fmt(t.htmlLang,data.level.score)} / 100`], [c.ui.quarter, lvl(data.level.previousQuarter)], [c.ui.year, lvl(data.level.previousYear)]])}
      <p class="threat-readout-copy">${esc(c.bands[band].copy)}</p>
      <div class="threat-meaning">
        <p class="threat-meaning-title">${esc(c.meaningTitle)}</p>
        <p>${esc(meaning)}</p>
      </div>
    </div>
    ${radar(t, data)}
  </section>

  ${dimensions(t, data)}
  ${bands(t, data.level.current)}
  <section class="threat-section"><h2 class="section-title">${esc(c.ui.changes)}</h2>
    <p class="section-sub">${esc(c.ui.updated)} · <time>${esc(data.updatedAt)}</time></p>
    <ul class="threat-revisions">${data.changelog.map(e => `<li><time>${esc(e.date)}</time><div><b>${esc(e.change[t.htmlLang])}</b><p>${esc(e.reason[t.htmlLang])}</p></div></li>`).join('')}</ul>
  </section>

  <p class="fine threat-disclaimer">${esc(c.disclaimer)}</p>`;
}
