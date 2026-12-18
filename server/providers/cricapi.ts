import type { BowlerScore, Fixture, Match, Provider, Result, Scorecard, ScorecardInnings } from '../types'

const API_BASE = 'https://api.cricapi.com/v1'

const internationalTeams = new Set([
  'afghanistan', 'australia', 'bangladesh', 'canada', 'england', 'hong kong',
  'india', 'ireland', 'italy', 'jersey', 'kenya', 'malaysia', 'namibia',
  'nepal', 'netherlands', 'new zealand', 'oman', 'pakistan',
  'papua new guinea', 'scotland', 'singapore', 'south africa', 'sri lanka',
  'rwanda', 'united arab emirates', 'united states', 'uganda', 'west indies', 'zimbabwe'
])
const teamAliases: Record<string, string> = {
  'uae': 'united arab emirates',
  'u.a.e.': 'united arab emirates',
  'usa': 'united states',
  'united states of america': 'united states',
  'png': 'papua new guinea',
  'wi': 'west indies'
}
const fixtureTeamCodes = new Set(['IND', 'AUS', 'ENG', 'RSA', 'NZ', 'SLA', 'PKA', 'BAN'])

type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const asString = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : ''

const asNumber = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const playerName = (value: unknown): string =>
  isRecord(value) ? asString(value.name) : ''

const inningsScorecardFrom = (value: unknown): ScorecardInnings[] => {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): ScorecardInnings[] => {
    if (!isRecord(item)) return []
    const batting = Array.isArray(item.batting) ? item.batting : []
    const bowling = Array.isArray(item.bowling) ? item.bowling : []
    const totals = isRecord(item.totals) ? item.totals : {}
    const extras = isRecord(item.extras) ? item.extras : {}

    return [{
      inning: asString(item.inning) || 'Innings',
      batting: batting.flatMap(entry => {
        if (!isRecord(entry)) return []
        const name = playerName(entry.batsman)
        if (!name) return []
        const dismissal = asString(entry['dismissal-text']) || asString(entry.dismissal)
        const hasBattingFigures = ['r', 'b', '4s', '6s']
          .some(key => entry[key] !== undefined && entry[key] !== '')
        if (!dismissal && !hasBattingFigures) return []
        return [{
          name,
          dismissal,
          notOut: /\bnot out\b/i.test(dismissal) || (!dismissal && hasBattingFigures),
          runs: asNumber(entry.r),
          balls: asNumber(entry.b),
          fours: asNumber(entry['4s']),
          sixes: asNumber(entry['6s']),
          strikeRate: asNumber(entry.sr)
        }]
      }),
      bowling: bowling.flatMap((entry): BowlerScore[] => {
        if (!isRecord(entry)) return []
        const name = playerName(entry.bowler)
        if (!name) return []
        return [{
          name,
          overs: String(entry.o ?? 0),
          maidens: asNumber(entry.m),
          runs: asNumber(entry.r),
          wickets: asNumber(entry.w),
          noBalls: asNumber(entry.nb),
          wides: asNumber(entry.wd),
          economy: asNumber(entry.eco)
        }]
      }),
      extras: asNumber(extras.r),
      total: asNumber(totals.R)
    }]
  })
}

const normalizedTeam = (team: string): string => {
  const normalized = team.toLowerCase().trim().replace(/\s+women$/, '')
  return teamAliases[normalized] ?? normalized
}

const inningsFrom = (value: unknown): Match['innings'] => {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): Match['innings'] => {
    if (!isRecord(item)) return []
    const runs = asNumber(item.r)
    const overs = asString(item.o) || String(asNumber(item.o))
    const overParts = /^(\d+)(?:\.(\d))?$/.exec(overs)
    const balls = overParts
      ? Number(overParts[1]) * 6 + Number(overParts[2] ?? 0)
      : 0

    return [{
      team: asString(item.inning) || asString(item.team),
      runs,
      wickets: asNumber(item.w),
      overs,
      runRate: balls > 0 && Number(overParts?.[2] ?? 0) < 6
        ? Number((runs * 6 / balls).toFixed(2))
        : 0
    }]
  })
}

const formatFrom = (value: string, name: string): Match['format'] | null => {
  const normalized = value.toLowerCase() || name.toLowerCase()
  if (/\btest\b/.test(normalized)) return 'Test'
  if (/\bodi\b/.test(normalized)) return 'ODI'
  if (/\bt20i?\b/.test(normalized)) return 'T20I'
  switch (normalized) {
    case 'test': return 'Test'
    case 'odi': return 'ODI'
    case 't20':
    case 't20i': return 'T20I'
    default: return null
  }
}

const isInternational = (teams: [string, string]): boolean =>
  teams.every(team => internationalTeams.has(normalizedTeam(team)))

const isLiveMatch = (match: JsonRecord, status: string, innings: Match['innings']): boolean => {
  if (match.matchEnded === true) return false

  const normalizedStatus = status.toLowerCase()
  if (/\b(won by|match drawn|drawn|abandoned|no result|cancelled|completed|result)\b/.test(normalizedStatus)) {
    return false
  }
  if (match.matchStarted === true) return true

  return innings.length > 0 ||
    /\b(live|in progress|innings break|stumps|lunch|tea|need \d+|trail by|lead by)\b/.test(normalizedStatus)
}

const mapMatch = (value: unknown): Match | null => {
  if (!isRecord(value)) return null

  const id = asString(value.id)
  const teamsValue = value.teams
  const teams: [string, string] = Array.isArray(teamsValue)
    ? [asString(teamsValue[0]), asString(teamsValue[1])]
    : ['', '']
  const format = formatFrom(asString(value.matchType), asString(value.name))
  const status = asString(value.status)
  const innings = inningsFrom(value.score)

  if (!id || !format || !teams[0] || !teams[1] || !isInternational(teams) || !isLiveMatch(value, status, innings)) {
    return null
  }

  return {
    id,
    series: asString(value.series) || asString(value.name) || `${teams[0]} vs ${teams[1]}`,
    format,
    status: status || 'In progress',
    live: true,
    venue: asString(value.venue),
    toss: asString(value.tossWinner) || undefined,
    teams,
    innings
  }
}

const fixtureTeamCode = (team: string): string | null =>
  /\[([A-Z]+)\]\s*$/.exec(team)?.[1] ?? null

const mapFixture = (value: unknown): Fixture | null => {
  if (!isRecord(value)) return null

  const id = asString(value.id)
  const teams: [string, string] = [asString(value.t1), asString(value.t2)]
  const state = asString(value.ms).toLowerCase()
  const dateTimeGMT = asString(value.dateTimeGMT)
  const timestamp = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(dateTimeGMT) ? dateTimeGMT : `${dateTimeGMT}Z`)

  if (
    !id ||
    !teams[0] ||
    !teams[1] ||
    Number.isNaN(timestamp) ||
    !teams.every(team => {
      const code = fixtureTeamCode(team)
      return code !== null && fixtureTeamCodes.has(code)
    }) ||
    state === 'result'
  ) {
    return null
  }

  return {
    id,
    series: asString(value.series),
    teams,
    startTime: new Date(timestamp).toISOString(),
    venue: asString(value.venue),
    scores: [asString(value.t1s), asString(value.t2s)],
    status: asString(value.status) || 'Schedule to be announced',
    matchType: asString(value.matchType),
    dateTimeGMT,
    state
  }
}

const fetchData = async (
  endpoint: string,
  params: Record<string, string>
): Promise<{ data: unknown; info: JsonRecord }> => {
  const key = process.env.CRICAPI_KEY?.trim()
  if (!key) throw new Error('Live scores need a free Cricket Data API key. Set CRICAPI_KEY in your .env file.')

  const url = new URL(`${API_BASE}/${endpoint}`)
  url.searchParams.set('apikey', key)
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)

  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`Cricket Data API returned HTTP ${response.status}.`)

  const payload: unknown = await response.json()
  if (!isRecord(payload) || payload.status !== 'success') {
    const reason = isRecord(payload) ? asString(payload.reason) : ''
    throw new Error(reason || 'Cricket Data API could not return scores. Check your API key and account limits.')
  }
  return {
    data: payload.data,
    info: isRecord(payload.info) ? payload.info : {}
  }
}

export const cricapi: Provider = {
  async live() {
    const firstPage = await fetchData('currentMatches', { offset: '0' })
    if (!Array.isArray(firstPage.data)) {
      throw new Error('Cricket Data API returned an invalid current-matches response.')
    }

    const allMatches: unknown[] = [...firstPage.data]
    const totalRows = asNumber(firstPage.info.totalRows)
    const pageSize = 25

    for (let offset = pageSize; offset < totalRows; offset += pageSize) {
      const page = await fetchData('currentMatches', { offset: String(offset) })
      if (!Array.isArray(page.data)) {
        throw new Error(`Cricket Data API returned an invalid matches page at offset ${offset}.`)
      }
      allMatches.push(...page.data)
    }

    return allMatches.flatMap(match => {
      const mapped = mapMatch(match)
      return mapped ? [mapped] : []
    })
  },
  async match(id) {
    const { data } = await fetchData('match_info', { id })
    return mapMatch(data)
  },
  async fixtures(): Promise<Fixture[]> {
    const { data } = await fetchData('cricScore', {})
    if (!Array.isArray(data)) {
      throw new Error('Cricket Data API returned an invalid fixtures response.')
    }

    return data.flatMap(item => {
      const fixture = mapFixture(item)
      return fixture ? [fixture] : []
    })
  },
  async results(): Promise<Result[]> {
    return []
  },
  async scorecard(id): Promise<Scorecard | null> {
    const { data } = await fetchData('match_scorecard', { id })
    if (!isRecord(data) || !Array.isArray(data.scorecard)) return null
    return { innings: inningsScorecardFrom(data.scorecard) }
  }
}
