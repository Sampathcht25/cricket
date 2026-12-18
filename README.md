# Cricket

Cricket is a desktop app for following men's and women's international cricket. It brings live scores,
upcoming fixtures, completed results, and available match scorecards into one Electron app.

## App Preview

![Cricket live scores screen](public/cricket-app-screenshot_1.png)
![Cricket live scores screen](public/cricket-app-screenshot_2.png)


<p align="center">
  <img src="public/icons/app_logo.jpg" alt="Cricket app logo" width="160">
</p>

## Purpose

The goal is to make international match information easy to follow from the desktop while being honest about
where the data comes from and how fresh it is. The app uses a local API and cache between the interface and
upstream score providers, so the interface can show the last successful data when a provider is unavailable
and identify it as stale instead of presenting it as current.

The current interface includes Live, Fixtures, Results, and match-detail views. Rankings and Favorites are
visible navigation items but are not implemented yet.

## Features

- Live scores, upcoming fixtures, and completed international match results.
- Match details and batting/bowling scorecards when the active provider supplies them.
- An ordered provider chain with fallback and a demo-data mode.
- A persistent server-side cache and freshness indicators.
- Electron desktop shell with a React and TypeScript interface.

## Run locally

Requires Node.js 22.12 or newer.

```sh
npm ci
cp .env.example .env
npm run dev
```

On Windows PowerShell, create the environment file with `Copy-Item .env.example .env`. The ESPN source does
not require an API key, and the optional Cricbuzz source can be left unconfigured. Keep `npm run dev` running
while using the app; it starts the API, web client, and Electron shell together.

The renderer communicates only with the local Express API. The server makes upstream requests, applies
provider fallback, and maintains the cache.

## Data sources and reliability

The default provider order is `espn,cricbuzz,mock`. If a provider errors, returns no usable data, or is
temporarily unavailable, the chain tries the next configured provider. A provider circuit opens after three
failures and is retried after 60 seconds. Mock mode (`CRICKET_PROVIDERS=mock`) is for demos and tests; its
scores are not real match data.

### ESPN

ESPN is the primary keyless source. These are unofficial public endpoints and may change, restrict access, or
become unavailable. The implementation currently uses:

- Scoreboard discovery: `https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket`
- Verified series scoreboard examples:
  - `https://site.api.espn.com/apis/site/v2/sports/cricket/24469/scoreboard`
  - `https://site.api.espn.com/apis/site/v2/sports/cricket/21284/scoreboard`
  - `https://site.api.espn.com/apis/site/v2/sports/cricket/1562333/scoreboard`
- Match summary and scorecard, fetched when a match is viewed:
  `https://site.web.api.espn.com/apis/site/v2/sports/cricket/{seriesId}/summary?event={eventId}`

Fixtures, live matches, and results are derived from event status in the verified discovery feed; the app does
not assume a separate verified ESPN endpoint for each category. The international filter uses observed source
fields: `internationalClassId` must be greater than zero, exactly two competitors must be present, and both
must be marked `isNational: true`. A and development sides (including XI, U19, Academy, and Emerging teams)
are excluded. This is intended to retain full men's and women's national teams and ICC or bilateral
internationals while excluding domestic competitions.

Scorecard fields vary by match and source. Batting, bowling, and partnership information is available from
verified summaries; fall of wickets and player of the match are shown only when supplied by the source.
Verified sample responses are stored in `server/providers/__fixtures__/`.

### Optional Cricbuzz provider

To use a self-hosted [cricbuzz-scraper](https://github.com/omkarcloud/cricbuzz-scraper), set `CRICBUZZ_API_URL`
to its base URL, such as `http://localhost:8000`. The scraper is a separate project and must be run separately.
Its documented routes include `/matches/live`, `/matches/upcoming`, `/matches/recent`, and
`/matches/scorecard?match=<id>`.

The adapter's behavior has not been verified against a running scraper in this project. In particular, its
scorecard response is not yet normalized here; scorecards currently rely on the verified ESPN summary source.
If the service is down or returns unusable data, the provider chain continues to the next configured source.

### Cache and refresh

- Live data is polled every minute while a match is live, or every 10 minutes otherwise.
- Fixtures and results are polled every 6 hours.
- A scorecard is fetched when its match is opened and refreshed no more often than every 30 seconds.
- Cache data is persisted at `.cache/cricket-cache.json` by default and survives server restarts.
- When an upstream poll fails, the last successful response remains available and is marked stale.
- Opening a view reads the local API cache; it does not force an upstream request.
- `GET /api/health` reports provider circuit state, failures, last success, and cache update timestamps.

## Configuration

Copy `.env.example` to `.env` and change only what you need.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Local Express API port. |
| `CRICKET_PROVIDERS` | `espn,cricbuzz,mock` | Ordered, comma-separated provider chain. |
| `CRICBUZZ_API_URL` | empty | Base URL for an optional self-hosted scraper. |
| `CRICKET_CACHE_FILE` | `.cache/cricket-cache.json` | Persistent cache file location. |
| `CRICKET_PROVIDER_MIN_INTERVAL_MS` | `1000` | Minimum spacing between provider calls. |
| `CRICKET_LIVE_POLL_MS` | `60000` | Live polling interval. |
| `CRICKET_IDLE_POLL_MS` | `600000` | Live-feed interval when no match is live. |
| `CRICKET_LIST_POLL_MS` | `21600000` | Fixtures/results polling interval. |
| `CRICKET_MATCH_POLL_MS` | `60000` | Match-detail polling interval. |
| `CRICKET_SCORECARD_POLL_MS` | `30000` | Scorecard polling interval. |

## Development and contribution guidelines

Contributions should preserve the app's focus on international cricket, transparent data freshness, and
graceful behavior when a provider is unavailable.

- Before changing provider behavior, verify the endpoint and response shape. Do not invent endpoints or
  populate missing fields with guessed values.
- Add or update representative fixtures and focused tests when changing provider parsing or normalization.
  Keep tests deterministic and independent of live provider availability.
- Preserve the boundary where the renderer calls the local API and the server owns upstream requests,
  polling, fallback, and caching.
- Treat provider data as optional: absent scorecard fields should remain absent rather than breaking a match
  view.
- Respect upstream terms, attribution requirements, rate limits, and access restrictions. These sources are
  unofficial and are not guaranteed service APIs.
- Do not commit `.env`, credentials, local cache files, `node_modules`, or generated build output.
- Run the relevant tests and build before submitting a change. Describe any provider or UI behavior that
  could not be verified locally.

## Tests and builds

```sh
npm test
npm run build
```

Available packaging scripts:

```sh
npm run dist:mac
npm run dist:win
```

macOS icons are generated from `public/icons/app_logo.jpg` during development startup and macOS packaging.
The development command starts the Express API automatically. A packaged app still requires the Express
server to be bundled and started separately; do not assume the current package is a standalone deployment.

## Troubleshooting

- **No live matches:** Check `/api/health` and the server logs. Provider availability and match coverage vary.
- **Stale data:** An upstream poll failed; the app is serving its last cached response.
- **Cricbuzz unavailable:** Confirm the scraper is running and `CRICBUZZ_API_URL` is reachable from the API
  server. Other configured providers should still be tried.
- **Demo scores appear:** Check the provider chain and `/api/health`. Set `CRICKET_PROVIDERS=mock` only when
  you explicitly want demo data.

## Source verification and limitations

During development, HTTP 200 responses were verified for the ESPN discovery endpoint, the three example
series scoreboards above, and the summary responses represented by
`server/providers/__fixtures__/espn-live-summary.sample.json` and
`server/providers/__fixtures__/espn-result-summary.sample.json`. This is a point-in-time observation, not a
guarantee of availability or permission to rely on these endpoints.

The implementation does not call `https://site.api.espn.com/apis/site/v2/sports/cricket/scoreboard` (it
returned HTTP 404 during verification). ESPNcricinfo's web page returned HTTP 403; no ESPNcricinfo-hosted JSON
endpoint was verified or assumed. The optional Cricbuzz scraper was not running locally, so its documented
routes were not HTTP-verified here. Some match fields may be unavailable because the source does not supply
them.

Review current provider terms and usage limits before distributing this app. Cricket is an independent
project and is not presented as an official ESPN or Cricbuzz product.

## Referencing this project

When writing about, demonstrating, or building on this project, link to the repository and identify the
specific release or commit you used. Cite the data provider separately when discussing match data; linking to
this app does not make it the source or owner of that data. Do not imply endorsement by ESPN, Cricbuzz, or
another provider.

Suggested citation (replace the placeholders with the actual repository and revision):

> Cricket. ([year]). [Repository URL] (release or commit: [identifier]). Accessed [date].

No license file is currently included in this repository. Do not assume that reuse, redistribution, or
contributions are covered by an open-source license; ask the maintainer to clarify licensing before relying
on those permissions.
