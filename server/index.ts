import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import { join } from 'node:path'
import { ChainProvider, type NamedProvider } from './providers/chain'
import { CricbuzzProvider } from './providers/cricbuzz'
import { EspnProvider } from './providers/espn'
import { mock } from './providers/mock'
import { PersistentCache } from './persistentCache'
import { CricketPoller } from './poller'

const providerFactories: Record<string, () => NamedProvider> = {
  espn: () => ({ name: 'espn', provider: new EspnProvider() }),
  cricbuzz: () => ({
    name: 'cricbuzz',
    provider: new CricbuzzProvider(process.env.CRICBUZZ_API_URL ?? '')
  }),
  mock: () => ({ name: 'mock', provider: mock })
}
const providerNames = (process.env.CRICKET_PROVIDERS ?? 'espn,cricbuzz,mock')
  .split(',')
  .map(name => name.trim().toLowerCase())
  .filter(Boolean)
const configuredProviders = providerNames.map(name => {
  const factory = providerFactories[name]
  if (!factory) throw new Error(`Unsupported provider "${name}" in CRICKET_PROVIDERS.`)
  return factory()
})
const minimumIntervalMs = Number(process.env.CRICKET_PROVIDER_MIN_INTERVAL_MS ?? 1_000)
if (!Number.isInteger(minimumIntervalMs) || minimumIntervalMs < 0) {
  throw new Error('CRICKET_PROVIDER_MIN_INTERVAL_MS must be a non-negative integer.')
}
const chain = new ChainProvider(configuredProviders, minimumIntervalMs)
const cachePath = process.env.CRICKET_CACHE_FILE ?? join(process.cwd(), '.cache', 'cricket-cache.json')
const poller = new CricketPoller(new PersistentCache(cachePath), chain)
const app = express()
app.use(cors({ origin: [/localhost/, /^file:/, /^null$/] }))
app.use(rateLimit({ windowMs: 60_000, limit: 120 }))
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Expires', '0')
  next()
})

app.get('/api/live', (_req, res) => {
  const cached = poller.live()
  res.json({
    matches: cached?.data ?? [],
    source: cached?.source ?? null,
    updatedAt: cached?.updatedAt ?? 0,
    stale: cached?.stale ?? true
  })
})

app.get('/api/fixtures', (_req, res) => {
  const cached = poller.fixtures()
  res.json({
    fixtures: cached?.data ?? [],
    source: cached?.source ?? null,
    updatedAt: cached?.updatedAt ?? 0,
    stale: cached?.stale ?? true
  })
})

app.get('/api/results', (_req, res) => {
  const cached = poller.results()
  res.json({
    results: cached?.data ?? [],
    source: cached?.source ?? null,
    updatedAt: cached?.updatedAt ?? 0,
    stale: cached?.stale ?? true
  })
})

app.get('/api/match/:id/scorecard', (req, res) => {
  res.json(poller.scorecard(req.params.id))
})

app.get('/api/match/:id', (req, res) => {
  res.json(poller.match(req.params.id))
})

app.get('/api/health', (_req, res) => {
  res.json(poller.health())
})

const port = Number(process.env.PORT ?? 4000)
void poller.start().then(() => {
  app.listen(port, () => console.log('Cricket API on', port))
}).catch(error => {
  console.error('Could not start cricket poller:', error)
  process.exitCode = 1
})
