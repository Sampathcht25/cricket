import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EspnProvider, espnInternals } from './espn'

afterEach(() => {
  vi.unstubAllGlobals()
})

const loadFixture = async (name: string): Promise<Record<string, unknown>> => {
  const contents = await readFile(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8')
  const parsed: unknown = JSON.parse(contents)
  if (typeof parsed !== 'object' || parsed === null || !('payload' in parsed)) {
    throw new Error(`Invalid saved ESPN fixture: ${name}`)
  }
  const payload = parsed.payload
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error(`Invalid ESPN fixture payload: ${name}`)
  }
  return payload as Record<string, unknown>
}

describe('ESPN normalization', () => {
  it('keeps international national-team events and excludes domestic fixtures', async () => {
    const payload = await loadFixture('espn-series-discovery.sample.json')
    const refs = espnInternals.eventRefsFrom(payload)
    const international = refs.filter(ref => espnInternals.isInternational(ref.event))

    expect(international).toHaveLength(1)
    const match = espnInternals.matchFrom(international[0])
    expect(match).not.toBeNull()
    if (!match) throw new Error('Verified international event did not normalize to a match.')
    expect(match.teams).toEqual(['New Zealand', 'India'])
    expect(match.innings[0]).toMatchObject({
      runs: 246,
      wickets: 5,
      overs: '85',
      runRate: 2.89
    })

    const domestic = refs.find(ref => ref.event.status === 'pre')
    expect(domestic).toBeDefined()
    if (!domestic) throw new Error('Expected the saved domestic fixture sample.')
    expect(espnInternals.isInternational(domestic.event)).toBe(false)
    expect(espnInternals.fixtureFrom(domestic)).toMatchObject({
      startTime: '2026-11-28T04:40:00.000Z',
      venue: 'Junction Oval, Melbourne',
      state: 'pre'
    })
  })

  it('normalizes the verified batting, bowling, extras, and partnerships cards', async () => {
    const payload = await loadFixture('espn-live-summary.sample.json')
    const scorecard = espnInternals.scorecardFrom(payload)

    expect(scorecard?.innings).toHaveLength(1)
    expect(scorecard?.innings[0]).toMatchObject({
      inning: 'New Zealand innings 1',
      extras: 20,
      total: 246
    })
    expect(scorecard?.innings[0].batting[0]).toMatchObject({
      name: 'TWM Latham',
      runs: 59,
      balls: 128,
      fours: 6
    })
    expect(scorecard?.innings[0].batting.find(batter => batter.name === 'TA Blundell')?.notOut).toBe(true)
    expect(scorecard?.innings[0].batting.find(batter => batter.name === 'TWM Latham')?.notOut).toBe(false)
    expect(scorecard?.innings[0].batting.some(batter => batter.name === 'JA Duffy')).toBe(false)
    expect(scorecard?.innings[0].didNotBat).toContain('JA Duffy')
    expect(scorecard?.innings[0].bowling[0]).toMatchObject({
      name: 'JJ Bumrah',
      runs: 37,
      wickets: 0,
      economy: 1.94
    })
    expect(scorecard?.innings[0].partnerships?.[0]).toEqual({
      players: ['DP Conway', 'TWM Latham'],
      runs: 77,
      balls: 156
    })
  })

  it('uses the verified ESPN discovery and viewed-match summary URLs', async () => {
    const discovery = await loadFixture('espn-series-discovery.sample.json')
    const summary = await loadFixture('espn-live-summary.sample.json')
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      return Response.json(url.includes('/summary?')
        ? summary
        : discovery)
    })
    vi.stubGlobal('fetch', fetchMock)

    const provider = new EspnProvider()
    await expect(provider.live()).resolves.toHaveLength(1)
    await provider.scorecard('espn:24469:1539443')

    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      'https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket',
      'https://site.web.api.espn.com/apis/site/v2/sports/cricket/24469/summary?event=1539443'
    ])
  })

  it('shares one discovery request between concurrent live, fixture, and result reads', async () => {
    const discovery = await loadFixture('espn-series-discovery.sample.json')
    const fetchMock = vi.fn(async () => Response.json(discovery))
    vi.stubGlobal('fetch', fetchMock)
    const provider = new EspnProvider()

    await Promise.all([provider.live(), provider.fixtures(), provider.results()])

    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
