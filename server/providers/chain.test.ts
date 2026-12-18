import { describe, expect, it, vi } from 'vitest'
import type { Match, Provider } from '../types'
import { ChainProvider } from './chain'

const match: Match = {
  id: 'test-match',
  series: 'Test series',
  format: 'Test',
  status: 'In progress',
  live: true,
  venue: 'Ground',
  teams: ['India', 'New Zealand'],
  innings: []
}

const providerWithLive = (live: Provider['live']): Provider => ({
  live,
  fixtures: async () => [],
  results: async () => [],
  match: async () => null,
  scorecard: async () => null
})

describe('ChainProvider', () => {
  it('falls back when the first provider returns an empty result', async () => {
    const firstLive = vi.fn(async () => [])
    const secondLive = vi.fn(async () => [match])
    const chain = new ChainProvider([
      { name: 'first', provider: providerWithLive(firstLive) },
      { name: 'second', provider: providerWithLive(secondLive) }
    ], 0)

    await expect(chain.live()).resolves.toEqual([match])
    expect(firstLive).toHaveBeenCalledOnce()
    expect(secondLive).toHaveBeenCalledOnce()
    expect(chain.sourceFor('live')).toBe('second')
  })

  it('opens a provider circuit after three failures and retries later', async () => {
    const primaryLive = vi.fn(async () => {
      throw new Error('offline')
    })
    const fallbackLive = vi.fn(async () => [match])
    const chain = new ChainProvider([
      { name: 'primary', provider: providerWithLive(primaryLive) },
      { name: 'fallback', provider: providerWithLive(fallbackLive) }
    ], 0, 3, 60_000)

    await chain.live()
    await chain.live()
    await chain.live()
    expect(primaryLive).toHaveBeenCalledTimes(3)
    expect(chain.health()[0]).toMatchObject({ state: 'open', failures: 3 })

    await chain.live()
    expect(primaryLive).toHaveBeenCalledTimes(3)
    expect(fallbackLive).toHaveBeenCalledTimes(4)
  })
})
