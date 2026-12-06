# BTC Quantum Radar

Check whether a Bitcoin, Ethereum, BNB Smart Chain or Solana address has already revealed its public key on-chain — and is therefore exposed to a quantum attacker running Shor's algorithm.

Static site, no framework. Seven languages. Every page is real HTML, generated at build time. Address checks run in the browser and do not use the site’s counter service.

The dashboard’s “Quantum fix, please” button shares one click count across all languages. Only the counter uses [a Cloudflare Worker and D1](worker/README.md); it does not receive wallet addresses. Deploy the counter before publishing the updated pages.

**Live:** https://btcquantumradar.com

---

## The model

An address is quantum-vulnerable for exactly one reason: **its public key has become public**. Amount, age and address novelty do not matter. So every check answers one question — where is the public key right now.

The supported chains do not share a shape, which is why one boolean is not enough:

| Chain | Protection | Exposure trigger | Verdict |
|---|---|---|---|
| Bitcoin | `HASH160(key)` | the script is first spent as a prevout | `spent_txo_count > 0` |
| Ethereum / BNB Smart Chain | `keccak256(key)[12:]` | the account first sends a transaction | `nonce > 0` |
| Solana | **none — the address is the key** | account creation | always true, unless it is a PDA |

### Seven states

| State | Meaning |
|---|---|
| `SAFE` | key is still behind the hash layer |
| `MEMPOOL` | a spend is in the mempool right now; roughly one block of exposure |
| `EXPOSED` | key is permanently committed on-chain |
| `ALWAYS` | exposed by construction (P2TR, P2PK, bare multisig, Solana EOA) |
| `NA` | no private key to recover (contract account, program-derived address) |
| `EMPTY` | never received funds |
| `ERROR` | the lookup failed |

### Two deliberate decisions

- **P2SH / P2WSH use the conservative reading.** Any spend counts as a possible key reveal. Strict redeem-script parsing (which ChainQuery uses for its lower bound) would clear the small set of timelock-only and hashlock-only scripts. This tool would rather over-report than miss.
- **A Solana token account inherits its owner's exposure.** ATAs are off-curve PDAs with no key of their own, but the tokens are controlled by an on-curve wallet. Reporting "not applicable" for an ATA would be actively misleading, so the check follows the `owner` link.

---

## Languages

English (default), 简体中文, 繁體中文, 日本語, 한국어, Русский, Español.

Each locale is a directory with its own static page, cross-linked with `hreflang`:

```
/index.html            en     (x-default)
/zh/index.html         zh-Hans
/zh-hant/index.html    zh-Hant
/ja/index.html         ja
/ko/index.html         ko
/ru/index.html         ru
/es/index.html         es
```

Each locale also has `ethereum-quantum-risk/`, `solana-quantum-risk/` and `taproot-quantum-risk/` beneath its home URL. The three landing pages share the checker; their titles, explanations and hints live in `content/topics.json`. Switching languages stays on the same topic.

Shared strings live in `i18n/*.json`. The build fails if any locale is missing a key or has an extra one, so translations cannot silently drift.

Runtime-only strings (the notes produced by the check engine) live in `assets/js/core/notes.js` and are keyed by a `code` the engine returns — the engine never emits prose.

The build also emits `assets/js/lang/<locale>.js`, one client dictionary per locale, and `app.js` imports only its own. That keeps the payload at 9–16 KB per page instead of shipping all seven.

`age` and `errors` live in the same JSON, so a verdict reads "3.7y" in English and "3.7 年" in Chinese, and engine failures surface as localized messages rather than raw error strings.

---

## The dashboard

The dashboard reads the [daily JSON](https://bitcoinyears.com/data/quantum/daily.json) from [Bitcoin Years, from Bitview data](https://bitcoinyears.com/). Each page credits the publisher and prints the dataset’s end date, not the build date. The total, circulating supply, address counts and seven-day change are baked into the HTML for crawlers and no-JS readers.

A scheduled GitHub Action checks for new data every morning at 09:00 Beijing time (01:00 UTC) and commits changed pages.

### Threat index data

`content/threat.json` drives both the homepage card and the `/quantum-threat/` page. Pushing it rebuilds every page, the same way the dashboard does.

Schema `1.1` keeps the measurements and their evidence together:

- `asOf` is the evidence cutoff; `updatedAt` is the dataset revision date. Neither is the build date.
- `level.current`, `previousQuarter` and `previousYear` (all under `level`) use the ten-level scale. `level.score` is the geometric mean of the five dimension scores on a 0–100 scale, **not** a probability of a key being broken.
- Each of `hardware`, `logical`, `error`, `resource` and `demonstrated` has a score, status, confidence, update date and a `metric` object. Keep the numeric `current`, `target` and `gapOrders` separate from the localized display values, units and basis. For some metrics a *lower* number is better.
- Each dimension carries its own historical observations, dated events and source links. Put corrections in `changelog` with both the change and its reason.
- Supply all seven languages (`en`, `zh-Hans`, `zh-Hant`, `ja`, `ko`, `ru`, `es`) for each localized field. Source citations retain their original titles.

**If the commit step cannot push**, the organisation has capped `GITHUB_TOKEN` at read-only (Settings → Actions → General → Workflow permissions will be greyed out). The run then finishes with a warning instead of failing. Two ways forward:

- add a `DASHBOARD_TOKEN` secret — a fine-grained PAT with `contents: write`; the workflow prefers it when present
- refresh by hand: `npm run build && git push`

Either way the page stays honest: the dashboard prints its snapshot date and marks itself stale once it is more than three weeks old.

To force a refresh:

```bash
npm run build
```

---

## Development

```bash
npm run build      # regenerate all 28 localized pages and their snapshots
npm run check      # fail if any page is stale (used in CI)
npm test           # run the offline JavaScript tests
npm run serve      # http://localhost:8080
```

The CLI runs the same engine without a browser:

```bash
node bin/check.mjs 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa
node bin/check.mjs --json btc:bc1p... eth:0x... bnb:0x... sol:...
```

---

## Data sources

| Chain | Endpoint | Used for |
|---|---|---|
| Bitcoin | `mempool.space/api` (Esplora) | balance, spend counts, history |
| BNB Smart Chain | `bsc-rpc.publicnode.com` | EVM account checks; use `bnb:0x…` (bare `0x…` defaults to Ethereum) |
| Ethereum | `ethereum-rpc.publicnode.com` | `eth_getCode` / `getTransactionCount` / `getBalance` |
| Solana | `solana-rpc.publicnode.com` | `getBalance` / `getAccountInfo` / `getTokenAccountsByOwner` |

The browser queries public nodes directly. To use your own nodes, change the endpoint in the relevant chain adapter.

Note: `api.mainnet-beta.solana.com` restricts CORS to `backend_traffic` and will not work from a browser.

---

## Known limits

This verdict is a **lower bound**, not a guarantee. It cannot see:

- **Off-chain signature leaks** — a published `personal_sign`, EIP-712 signature, shared PSBT or message signature exposes the key exactly as a spend would.
- **Cross-chain key reuse** — the same private key exposed on another chain can compromise a Bitcoin address that never spent.
- **Mempool timing** — depends on the node's real-time view.
- **History depth** — walks are capped at 250 transactions; older addresses report their first reveal as a lower bound.
- **Already broken, not yet spent** — undetectable.

---

## Structure

```
template.html                 page skeleton, one {{placeholder}} per string
threat.template.html          skeleton for /quantum-threat/
404.template.html             the not-found page
partials/header.html          shared header, so pages cannot drift
partials/footer.html          shared footer
i18n/*.json                   seven locales
content/news.json             news feed: date, source, link, optional avatar, per-locale text
content/threat.json           threat index: level, five scores, sources
scripts/build.mjs             template + locales -> static pages + dashboard
scripts/threat.mjs            threat level card + five-dimension page
.github/workflows/            daily dashboard refresh
sitemap.xml                   generated index → dashboard, quantum-threat and topics sitemaps
robots.txt                    generated
llms.txt                      generated: the site described for language models
index.html, ja/, zh/, ...     generated — do not edit by hand
quantum-threat/, zh/quantum-threat/, ...  generated threat index, one per locale

assets/style.css              design system
assets/og/<lang>.png          localized 1200×630 homepage social cards
assets/js/
  app.js                      form handling + result rendering
  news.js                     news feed: optional relative date labels
  chrome.js                   theme toggle + language popover, shared by every page
  lang/<locale>.js            generated client dictionary, one per locale
  core/address.js             bech32, bech32m, base58check, Ed25519 on-curve
  core/explain.js             risk-state vocabulary
  core/notes.js               runtime note strings, seven languages
  core/result.js              shared result shape + localized age formatting
  chains/btc.js               Bitcoin verdict
  chains/eth.js               Ethereum verdict
  chains/sol.js               Solana verdict
  util/sha256.js              pure-JS SHA-256 (synchronous, for base58check)
  util/http.js                fetch + JSON-RPC with timeouts

bin/check.mjs                 CLI
test/decode.test.mjs          decoder tests against real Ed25519 keys
test/engine.test.mjs          engine tests with a stubbed fetch
test/threat.test.mjs          threat data + generated page checks
```

### News feed

`content/news.json` holds the entries shown in the "Updates from official sources" section. Each item has a `date` (`YYYY-MM-DD`), a `source`, an optional `url` and optional `avatar`, plus a `text` object with one string per locale. The build fails if a locale is missing, so a new entry cannot ship half-translated.

- Entries are sorted newest first. All text, dates and links are generated as static HTML. The first three entries stay visible; native `<details>` lets readers open older entries even without JavaScript.
- `avatar` may be omitted. The avatar circle then shows the first character of `source`.
- An `https://` link opens in a new tab; an in-page `#anchor` links to that section. A `/topic/` path links to that topic in the current language.
- The "today / 2 months ago" label is computed in the browser from `date`, so it does not go stale between builds.

### SEO

- Every page is static HTML; only check results are rendered at runtime.
- Reciprocal `hreflang` across the seven translations of each route, plus a route-specific English `x-default`, mirrored in the three child sitemaps linked from `sitemap.xml`. All pages display daily dashboard data. The optional `daily` hint and priorities (dashboard 1.0, threat index 0.9, topic guides 0.8) are language-neutral; Google ignores both hints.
- Regenerate only the seven Open Graph / Twitter PNGs with `python3 scripts/generate-og.py` after changing `brand`, `hero.tagline` or `assets/logo.svg` (macOS font and dependency setup at the top of the script). Check them with `node --test test/og.test.mjs`; neither command builds pages.
- Localized Open Graph / Twitter cards. Each page describes the shared `WebApplication`, its own `WebPage`, and the FAQ actually shown on the page. The translated homepages are peers, not a breadcrumb hierarchy.
- On a substantive content or feature change, bump `contentModified` in each affected `i18n/*.json` (all seven for a shared change). The newer of this date and the displayed dashboard snapshot supplies both `WebPage.dateModified` and sitemap `lastmod`. A routine rebuild does not advance either date.
- `.github/workflows/indexnow.yml` notifies IndexNow after the Pages deployment succeeds: it hashes every sitemap HTML page, confirms the public key file and the changed pages are live at exactly that revision, then POSTs only the changed URLs. Google ignores IndexNow; Search Console and Bing Webmaster Tools still need a one-time manual verification and sitemap submission.
- The dashboard figures are baked, so crawlers index real numbers.
- A footer language row lists all seven locales as plain links, so a reader who
  scrolled to the bottom never has to hunt for the header popover.
- `llms.txt` is generated at build time from the same data as the dashboard, so
  its snapshot date and exposure figure cannot drift from the site.
- `404.html` is `noindex`, carries no canonical URL, uses absolute asset paths
  (GitHub Pages serves it at whatever path was requested) and swaps its copy
  into the visitor's language from data baked into the page.

### Adding a chain

Implement `check(addr) -> CheckResult` (see `core/result.js`), register it in `app.js` and `bin/check.mjs`, and add a detection rule to `detectChain` in `core/address.js`. Add the type's prose to every `i18n/*.json` — the build will tell you if you missed one.

---

## License

MIT
