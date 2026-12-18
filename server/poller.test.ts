import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import type { Fixture, Match, Provider, Result, Scorecard } from './types'
import { PersistentCache } from './persistentCache'
import { CricketPoller } from './poller'
import { ChainProvider } from './providers/chain'

test('does not refresh providers on startup while persisted data is still fresh', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cricket-poller-test-'))
  const cachePath = join(directory, 'cache.json')
  const cache = new PersistentCache(cachePath)
  const updatedAt = Date.now()
  await Promise.all([
    cache.set<Match[]>('live', { data: [], source: 'espn', updatedAt, stale: false }),
    cache.set<Fixture[]>('fixtures', { data: [], source: 'espn', updatedAt, stale: false }),
    cache.set<Result[]>('results', { data: [], source: 'espn', updatedAt, stale: false })
  ])
  const calls = { live: 0, fixtures: 0, results: 0 }
  const provider: Provider = {
    async live() { calls.live += 1; return [] },
    async fixtures() { calls.fixtures += 1; return [] },
    async results() { calls.results += 1; return [] },
    async match() { return null },
    async scorecard() { return null }
  }
  const poller = new CricketPoller(
    new PersistentCache(cachePath),
    new ChainProvider([{ name: 'test', provider }], 0)
  )

  try {
    await poller.start()
    assert.deepEqual(calls, { live: 0, fixtures: 0, results: 0 })
    assert.equal(poller.live()?.stale, false)
  } finally {
    poller.stop()
    await rm(directory, { recursive: true, force: true })
  }
})

test('marks an expired scorecard stale while refreshing its server cache', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cricket-scorecard-test-'))
  const cache = new PersistentCache(join(directory, 'cache.json'))
  const oldScorecard: Scorecard = {
    innings: [{
      inning: 'India innings 1',
      batting: [],
      bowling: [],
      extras: 0,
      total: 100
    }]
  }
  await cache.set('scorecard:espn:24469:1539443', {
    data: oldScorecard,
    source: 'espn',
    updatedAt: Date.now() - 120_000,
    stale: false
  })
  const freshScorecard: Scorecard = {
    innings: [{
      inning: 'India innings 1',
      batting: [],
      bowling: [],
      extras: 0,
      total: 150
    }]
  }
  let scorecardCalls = 0
  const provider: Provider = {
    async live() { return [] },
    async fixtures() { return [] },
    async results() { return [] },
    async match() { return null },
    async scorecard() { scorecardCalls += 1; return freshScorecard }
  }
  const poller = new CricketPoller(cache, new ChainProvider([{ name: 'espn', provider }], 0))

  try {
    const response = poller.scorecard('espn:24469:1539443')
    assert.equal(response.stale, true)
    assert.equal(response.scorecard?.innings[0].total, 100)
    await new Promise(resolve => setTimeout(resolve, 50))
    const refreshed = poller.scorecard('espn:24469:1539443')
    assert.equal(scorecardCalls, 1)
    assert.equal(refreshed.stale, false)
    assert.equal(refreshed.scorecard?.innings[0].total, 150)
  } finally {
    poller.stop()
    await rm(directory, { recursive: true, force: true })
  }
})
