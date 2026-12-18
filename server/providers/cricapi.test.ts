import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { cricapi } from './cricapi'
import { providerErrorResponse } from '../httpErrors'
import { cached } from '../cache'

const originalKey = process.env.CRICAPI_KEY
const originalFetch = globalThis.fetch

afterEach(() => {
  if (originalKey === undefined) delete process.env.CRICAPI_KEY
  else process.env.CRICAPI_KEY = originalKey
  globalThis.fetch = originalFetch
})

test('returns only active international matches with parsed innings', async () => {
  process.env.CRICAPI_KEY = 'test-key'
  globalThis.fetch = async () => Response.json({
    status: 'success',
    data: [
      {
        id: 'international-live',
        name: 'Australia tour of India',
        matchType: 't20',
        status: 'India need 24 runs',
        matchStarted: true,
        teams: ['India', 'Australia'],
        score: [{ inning: 'India Inning 1', r: 176, w: 4, o: 18.2 }],
        venue: 'Mumbai'
      },
      {
        id: 'womens-international-live',
        name: 'Uganda Women vs Rwanda Women, Womens T20I Series',
        matchType: 't20',
        status: 'Uganda Women opt to bat',
        matchStarted: true,
        teams: ['Uganda Women', 'Rwanda Women'],
        score: [{ inning: 'Uganda Women Inning 1', r: 42, w: 1, o: 5.2 }],
        venue: 'Entebbe'
      },
      {
        id: 'franchise-live',
        name: 'Indian Premier League',
        matchType: 't20',
        status: 'Live',
        matchStarted: true,
        teams: ['Mumbai Indians', 'Chennai Super Kings'],
        score: [{ inning: 'Mumbai Indians Inning 1', r: 100, w: 2, o: 12 }]
      },
      {
        id: 'upcoming-international',
        name: 'New Zealand tour of England',
        matchType: 'odi',
        status: 'Match starts at 14:00 GMT',
        matchStarted: false,
        teams: ['England', 'New Zealand'],
        score: []
      },
      {
        id: 'ended-international',
        name: 'Australia tour of India',
        matchType: 'test',
        status: 'Australia won by 5 wickets',
        matchStarted: true,
        matchEnded: true,
        teams: ['India', 'Australia'],
        score: [{ inning: 'Australia Inning 2', r: 200, w: 5, o: 48 }]
      }
    ]
  })

  const matches = await cricapi.live()

  assert.equal(matches.length, 2)
  assert.equal(matches[0].id, 'international-live')
  assert.equal(matches[0].format, 'T20I')
  assert.equal(matches[0].innings[0].runRate, 9.6)
  assert.equal(matches[1].id, 'womens-international-live')
})

test('fails clearly when the API key is missing', async () => {
  delete process.env.CRICAPI_KEY
  await assert.rejects(cricapi.live(), /Set CRICAPI_KEY in your \.env file/)
})

test('reports provider daily quota exhaustion as HTTP 429', () => {
  assert.deepEqual(providerErrorResponse(new Error('hits today exceeded hits limit'), 'fallback'), {
    status: 429,
    error: 'Cricket Data daily API request limit reached. Wait for the provider quota to reset or use an API key with available quota.'
  })
})

test('preserves stale live data when a forced refresh fails', async () => {
  const cache = new Map<string, { at: number; data: unknown }>()
  const previousScores = [{ id: 'cached-live-match' }]
  cache.set('live', { at: Date.now() - 60_000, data: previousScores })

  const result = await cached(cache, 'live', 90_000, async () => {
    throw new Error('hits today exceeded hits limit')
  }, true)

  assert.deepEqual(result.data, previousScores)
  assert.ok(result.updatedAt < Date.now())
})

test('fetches cricScore fixtures and keeps only requested international team codes', async () => {
  process.env.CRICAPI_KEY = 'test-key'
  globalThis.fetch = async input => {
    const url = new URL(String(input))
    assert.match(url.pathname, /\/cricScore$/)
    assert.equal(url.searchParams.get('apikey'), 'test-key')
    return Response.json({
      status: 'success',
      data: [
        {
          id: 'india-new-zealand',
          t1: 'India [IND]',
          t2: 'New Zealand [NZ]',
          t1s: '246/5 (85)',
          t2s: '',
          status: 'Day 1: Stumps',
          ms: 'fixture',
          matchType: 'test',
          dateTimeGMT: '2026-11-27T22:00:00',
          series: 'India tour of New Zealand'
        },
        {
          id: 'pakistan-sri-lanka',
          t1: 'Pakistan A [PKA]',
          t2: 'Sri Lanka A [SLA]',
          t1s: '',
          t2s: '',
          status: 'Match starts soon',
          ms: 'fixture',
          dateTimeGMT: '2026-11-28T08:00:00'
        },
        {
          id: 'club-match',
          t1: 'Mumbai Indians [MI]',
          t2: 'Chennai Super Kings [CSK]',
          ms: 'fixture'
        },
        {
          id: 'completed-match',
          t1: 'Australia [AUS]',
          t2: 'England [ENG]',
          status: 'Australia won',
          ms: 'result'
        }
      ]
    })
  }

  const fixtures = await cricapi.fixtures()

  assert.equal(fixtures.length, 2)
  assert.deepEqual(fixtures[0], {
    id: 'india-new-zealand',
    series: 'India tour of New Zealand',
    teams: ['India [IND]', 'New Zealand [NZ]'],
    startTime: '2026-11-27T22:00:00.000Z',
    venue: '',
    scores: ['246/5 (85)', ''],
    status: 'Day 1: Stumps',
    matchType: 'test',
    dateTimeGMT: '2026-11-27T22:00:00',
    state: 'fixture'
  })
  assert.equal(fixtures[1].id, 'pakistan-sri-lanka')
})

test('paginates current matches and infers Test format when matchType is absent', async () => {
  process.env.CRICAPI_KEY = 'test-key'
  globalThis.fetch = async input => {
    const url = new URL(String(input))
    if (url.searchParams.get('offset') === '0') {
      return Response.json({ status: 'success', data: [], info: { totalRows: 26 } })
    }

    return Response.json({
      status: 'success',
      info: { totalRows: 26 },
      data: [{
        id: 'india-new-zealand-test',
        name: 'New Zealand vs India, 2nd Test, India tour of New Zealand 2026',
        status: 'Day 1: 2nd Session - India opt to bowl',
        matchStarted: false,
        matchEnded: false,
        teams: ['New Zealand', 'India'],
        score: [{ inning: 'New Zealand Inning 1', r: 130, w: 4, o: 49.1 }]
      }]
    })
  }

  const matches = await cricapi.live()

  assert.equal(matches.length, 1)
  assert.equal(matches[0].id, 'india-new-zealand-test')
  assert.equal(matches[0].format, 'Test')
  assert.equal(matches[0].innings[0].runs, 130)
  assert.equal(matches[0].innings[0].overs, '49.1')
  assert.equal(matches[0].innings[0].runRate, 2.64)
})

test('maps Cricket Data batting and bowling scorecard entries', async () => {
  process.env.CRICAPI_KEY = 'test-key'
  globalThis.fetch = async input => {
    const url = new URL(String(input))
    assert.match(url.pathname, /\/match_scorecard$/)
    assert.equal(url.searchParams.get('id'), 'test-match')
    return Response.json({
      status: 'success',
      data: {
        scorecard: [{
          inning: 'New Zealand Inning 1',
          batting: [{
            batsman: { name: 'Kane Williamson' },
            'dismissal-text': 'c Rahul b Jadeja',
            r: 45,
            b: 90,
            '4s': 5,
            '6s': 0,
            sr: 50
          }],
          bowling: [{
            bowler: { name: 'Ravindra Jadeja' },
            o: 18,
            m: 4,
            r: 42,
            w: 2,
            nb: 0,
            wd: 1,
            eco: 2.33
          }],
          extras: { r: 8 },
          totals: { R: 130 }
        }]
      }
    })

    test('excludes players with no batting figures or dismissal from the batting table', async () => {
      process.env.CRICAPI_KEY = 'test-key'
      globalThis.fetch = async () => Response.json({
        status: 'success',
        data: {
          scorecard: [{
            batting: [
              { batsman: { name: 'Batter' }, 'dismissal-text': 'not out', r: 0, b: 0, '4s': 0, '6s': 0, sr: 0 },
              { batsman: { name: 'Did not bat' }, 'dismissal-text': '', r: '', b: '', '4s': '', '6s': '', sr: '' }
            ],
            bowling: [],
            extras: { r: 0 },
            totals: { R: 0 }
          }]
        }
      })

      const scorecard = await cricapi.scorecard('test-match')
      assert.deepEqual(scorecard?.innings[0].batting.map(batter => batter.name), ['Batter'])
    })
  }

  const scorecard = await cricapi.scorecard('test-match')

  assert.equal(scorecard?.innings.length, 1)
  assert.deepEqual(scorecard?.innings[0].batting[0], {
    name: 'Kane Williamson',
    dismissal: 'c Rahul b Jadeja',
    notOut: false,
    runs: 45,
    balls: 90,
    fours: 5,
    sixes: 0,
    strikeRate: 50
  })
  assert.deepEqual(scorecard?.innings[0].bowling[0], {
    name: 'Ravindra Jadeja',
    overs: '18',
    maidens: 4,
    runs: 42,
    wickets: 2,
    noBalls: 0,
    wides: 1,
    economy: 2.33
  })
  assert.equal(scorecard?.innings[0].total, 130)
  assert.equal(scorecard?.innings[0].extras, 8)
})

test('surfaces provider reason when scorecard coverage is unavailable', async () => {
  process.env.CRICAPI_KEY = 'test-key'
  globalThis.fetch = async () => Response.json({
    status: 'failure',
    reason: 'ERR: Scorecard test-match not found'
  })

  await assert.rejects(cricapi.scorecard('test-match'), /Scorecard test-match not found/)
})
