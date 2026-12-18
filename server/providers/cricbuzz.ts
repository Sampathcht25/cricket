import type { Fixture, Match, Provider, Result, Scorecard } from '../types'
import { requestJson } from './http'

type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const records = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : []

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''

const number = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(text(value))
  return Number.isFinite(parsed) ? parsed : 0
}

const arrayAt = (value: JsonRecord, key: string): unknown[] =>
  Array.isArray(value[key]) ? value[key] : []

const groupsFrom = (payload: unknown): JsonRecord[] => {
  if (!isRecord(payload)) throw new Error('Cricbuzz scraper returned an invalid response.')
  if (Array.isArray(payload.groups)) return records(payload.groups)
  if (isRecord(payload.data) && Array.isArray(payload.data.groups)) return records(payload.data.groups)
  return []
}

interface GroupMatch {
  group: JsonRecord
  series: JsonRecord
  match: JsonRecord
}

const matchesFrom = (payload: unknown): GroupMatch[] =>
  groupsFrom(payload).flatMap(group =>
    arrayAt(group, 'series').flatMap(seriesValue => {
      if (!isRecord(seriesValue)) return []
      return arrayAt(seriesValue, 'matches').flatMap(matchValue =>
        isRecord(matchValue) ? [{ group, series: seriesValue, match: matchValue }] : []
      )
    })
  )

const isInternationalGroup = ({ group }: GroupMatch): boolean =>
  /\binternational\b/i.test(text(group.type))

const teamName = (value: unknown): string => {
  if (!isRecord(value)) return ''
  return text(value.name) || text(value.displayName) || text(value.short_name) || text(value.shortName)
}

const teamsFrom = (match: JsonRecord): [string, string] => [
  teamName(match.team1),
  teamName(match.team2)
]

const formatFrom = (match: JsonRecord): Match['format'] | null => {
  const format = (text(match.format) || text(match.matchType)).toLowerCase()
  if (format.includes('test')) return 'Test'
  if (format.includes('odi')) return 'ODI'
  if (format.includes('t20')) return 'T20I'
  return null
}

const teamInnings = (value: unknown): Match['innings'][number] | null => {
  if (!isRecord(value)) return null
  const innings = Array.isArray(value.innings) ? records(value.innings) : [value]
  const scoreRecords = innings.flatMap(item => {
    const runs = number(item.runs ?? item.score)
    if (runs === 0 && item.wickets === undefined && item.overs === undefined) return []
    const overs = text(item.overs) || '0'
    const overParts = /^(\d+)(?:\.(\d))?$/.exec(overs)
    const balls = overParts ? Number(overParts[1]) * 6 + Number(overParts[2] ?? 0) : 0
    return [{
      team: text(item.teamName) || teamName(value),
      runs,
      wickets: number(item.wickets),
      overs,
      runRate: balls ? Number((runs * 6 / balls).toFixed(2)) : 0
    }]
  })
  return scoreRecords[0] ?? null
}

const matchFrom = ({ series, match }: GroupMatch): Match | null => {
  const teams = teamsFrom(match)
  const format = formatFrom(match)
  const id = text(match.id)
  if (!id || !teams[0] || !teams[1] || !format) return null
  const innings = [teamInnings(match.team1), teamInnings(match.team2)]
    .flatMap(item => item ? [item] : [])
  const status = text(match.status) || text(match.state) || 'In progress'
  return {
    id: `cricbuzz:${id}`,
    series: text(series.name) || 'International cricket',
    format,
    status,
    live: !/\b(completed|result|upcoming|scheduled)\b/i.test(status),
    venue: text(match.venue),
    teams,
    innings
  }
}

const fixtureFrom = ({ series, match }: GroupMatch): Fixture | null => {
  const teams = teamsFrom(match)
  const id = text(match.id)
  const rawTime = text(match.startTime) || text(match.start_time) || text(match.date)
  const parsedTime = Date.parse(rawTime)
  if (!id || !teams[0] || !teams[1] || Number.isNaN(parsedTime)) return null
  return {
    id: `cricbuzz:${id}`,
    series: text(series.name) || 'International cricket',
    teams,
    startTime: new Date(parsedTime).toISOString(),
    venue: text(match.venue),
    scores: [
      text(isRecord(match.team1) ? match.team1.score : ''),
      text(isRecord(match.team2) ? match.team2.score : '')
    ],
    status: text(match.status) || text(match.state) || 'Scheduled',
    matchType: text(match.format) || text(match.matchType),
    state: text(match.state) || 'pre'
  }
}

const resultFrom = ({ series, match }: GroupMatch): Result | null => {
  const teams = teamsFrom(match)
  const id = text(match.id)
  const rawDate = text(match.startTime) || text(match.start_time) || text(match.date)
  const parsedDate = Date.parse(rawDate)
  if (!id || !teams[0] || !teams[1] || Number.isNaN(parsedDate)) return null
  const winner = text(match.winner)
  const status = text(match.status) || text(match.state) || 'Completed'
  return {
    id: `cricbuzz:${id}`,
    series: text(series.name) || 'International cricket',
    date: new Date(parsedDate).toISOString(),
    venue: text(match.venue),
    teams,
    scores: [
      text(isRecord(match.team1) ? match.team1.score : ''),
      text(isRecord(match.team2) ? match.team2.score : '')
    ],
    winner: winner || 'No result',
    margin: status
  }
}

export class CricbuzzProvider implements Provider {
  constructor(private readonly baseUrl: string) {}

  private async get(path: string): Promise<unknown> {
    return requestJson(this.url(path).toString())
  }

  private url(path: string): URL {
    if (!this.baseUrl.trim()) throw new Error('Set CRICBUZZ_API_URL to enable the self-hosted Cricbuzz fallback.')
    return new URL(path, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`)
  }

  async live(): Promise<Match[]> {
    const payload = await this.get('matches/live')
    return matchesFrom(payload)
      .filter(isInternationalGroup)
      .flatMap(item => {
        const match = matchFrom(item)
        return match?.live ? [match] : []
      })
  }

  async fixtures(): Promise<Fixture[]> {
    return matchesFrom(await this.get('matches/upcoming'))
      .filter(isInternationalGroup)
      .flatMap(item => {
        const fixture = fixtureFrom(item)
        return fixture ? [fixture] : []
      })
  }

  async results(): Promise<Result[]> {
    return matchesFrom(await this.get('matches/recent'))
      .filter(isInternationalGroup)
      .flatMap(item => {
        const result = resultFrom(item)
        return result ? [result] : []
      })
  }

  async match(id: string): Promise<Match | null> {
    const rawId = id.startsWith('cricbuzz:') ? id.slice('cricbuzz:'.length) : id
    const matches = matchesFrom(await this.get('matches/live')).filter(isInternationalGroup)
    const ref = matches.find(item => text(item.match.id) === rawId)
    return ref ? matchFrom(ref) : null
  }

  async scorecard(_id: string): Promise<Scorecard | null> {
    if (!this.baseUrl.trim()) throw new Error('Set CRICBUZZ_API_URL to enable the self-hosted Cricbuzz fallback.')
    throw new Error('Cricbuzz scorecard fields have not been verified against a running self-hosted instance.')
  }
}
