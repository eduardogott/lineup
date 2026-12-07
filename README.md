# Lineup Builder

A football lineup builder that runs in the browser, inspired by the old LineupBuilder.com.
It is plain HTML/CSS/JS with no build step. It runs at **https://lineup.gttr.com.br** and is served
by Cloudflare as a static-assets Worker.

## Player syntax

| Text | Meaning |
|---|---|
| `Gerrard` | Player name |
| `Gerrard 8` | Shirt number, shown on the shirt |
| `(C) Gerrard` | Captain |
| `Gerrard [8.5]` | Rating, shown as a colored badge |
| `Gerrard \| Allen` or `Gerrard / Allen` | Allen is a reserve, shown under Gerrard on a grey background |
| `Gerrard \| Allen 65'` | Allen came on at 65' (swap icon, highlighted) |
| `Gerrard \| Allen '` | Allen came on, minute unknown (a lone apostrophe) |

You can add as many players after `|` as you like, for example
`(C) Gerrard 8 [8.5] | Allen 28 65' | Reserve 30`.

## Controls

- Drag players anywhere on the pitch.
- Press **Enter** or double-click a player to edit the name on the pitch. **Tab** goes to the next player and **Esc** cancels.
- Drag the green ↗ handle of the selected player to draw a movement arrow. Click an arrow and press **Delete** to remove it, or drag its end back onto the player.
- The **arrow keys** nudge the selected player. Hold **Shift** to move faster.
- Side panel tabs: **Team** (title, subtitle, coach, 15 formations), **Players** (all 11 at once, editable
  position labels), **Bench** (unused substitutes, listed under the pitch) and **Style** (kits, colors, pitch).
- **How it works** opens a guide with examples. It also opens on your first visit.
- **Download PNG/SVG**, or **Copy share link**, which puts the whole lineup in the URL.
  The lineup is also saved automatically in your browser.

## Project layout

```
public/                 the site, served as-is
  index.html, app.js, style.css, favicon.svg
  fonts/                Barlow and Barlow Condensed (SIL OFL), self-hosted; embedded into exports
  parser.js             the player syntax parser (browser and Node)
  _headers              CSP and other security headers
test/                   node:test tests (npm test)
wrangler.toml           Cloudflare Worker config: static assets + custom domain
.github/workflows/      CI (tests) and Deploy (tests, then deploy to Cloudflare)
```

## Development

```bash
npm install
npm run dev      # http://localhost:8787 (or simply open public/index.html)
npm test
```

`public/parser.js` contains the syntax parser and also works in Node:

```js
const { parsePlayer } = require('./public/parser.js');
parsePlayer("(C) Gerrard 8 | Allen 28");
```

## Deploying

Every push to `main` runs the tests and then deploys (`.github/workflows/deploy.yml`). Other
branches and pull requests only run the tests and a Wrangler dry run (`ci.yml`). You can also run
the deploy by hand from the Actions tab.

Add these repository secrets (Settings → Secrets and variables → Actions):

| Secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID (right side) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers**. Under *Zone Resources*, include the `gttr.com.br` zone. |

On the first deploy, Cloudflare attaches the custom domain `lineup.gttr.com.br`, which creates
the DNS record and the certificate. The `gttr.com.br` zone must be in the same Cloudflare account,
and there must not already be a DNS record named `lineup`. The site is also served at
`https://lineup.<your-subdomain>.workers.dev`.

To deploy from your own machine: `npx wrangler login`, then `npm run deploy`.
