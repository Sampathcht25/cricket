import type {
  BatterScore,
  BowlerScore,
  Fixture,
  Innings,
  Match,
  Partnership,
  Provider,
  Result,
  Scorecard,
  ScorecardInnings
} from '../types'
import { requestJson } from './http'

const DISCOVERY_URL = 'https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket'
const SUMMARY_BASE_URL = 'https://site.web.api.espn.com/apis/site/v2/sports/cricket'
const INDEX_TTL_MS = 30_000

type JsonRecord = Record<string, unknown>
interface EventRef {
  seriesId: string
  series: string
  event: JsonRecord
}

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const records = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : []

const stringValue = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''

const numberValue = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

const recordAt = (value: unknown, key: string): JsonRecord =>
  isRecord(value) && isRecord(value[key]) ? value[key] : {}

const isoDate = (value: unknown): string => {
  const timestamp = Date.parse(stringValue(value))
  return Number.isNaN(timestamp) ? '' : new Date(timestamp).toISOString()
}

const eventRefsFrom = (payload: unknown): EventRef[] => {
  if (!isRecord(payload)) throw new Error('ESPN returned an invalid cricket scoreboard response.')
  const sports = records(payload.sports)
  return sports.flatMap(sport =>
    records(sport.leagues).flatMap(league =>
      records(league.events).map(event => ({
        seriesId: stringValue(league.id),
        series: stringValue(league.name),
        event
      }))
    )
  )
}

const teamNames = (event: JsonRecord): [string, string] => {
  const competitors = records(event.competitors)
  return [
    stringValue(competitors[0]?.displayName),
    stringValue(competitors[1]?.displayName)
  ]
}

const isInternational = (event: JsonRecord): boolean => {
  const internationalClassId = Number(stringValue(recordAt(event, 'class').internationalClassId))
  const competitors = records(event.competitors)
  if (internationalClassId <= 0 || competitors.length !== 2) return false
  if (!competitors.every(team => team.isNational === true)) return false
  return teamNames(event).every(name =>
    Boolean(name) && !/\b(?:A|XI|U-?19|academy|emerging)\b/i.test(name)
  )
}

const eventState = (event: JsonRecord): string => {
  if (typeof event.status === 'string') return event.status
  const status = recordAt(event, 'status')
  const fullStatus = recordAt(event, 'fullStatus')
  const statusType = recordAt(status, 'type')
  const fullStatusType = recordAt(fullStatus, 'type')
  return stringValue(fullStatusType.state) || stringValue(statusType.state) ||
    stringValue(fullStatus.state) || stringValue(status.state)
}

const eventSummary = (event: JsonRecord): string => {
  const fullStatus = recordAt(event, 'fullStatus')
  const status = recordAt(event, 'status')
  return stringValue(fullStatus.longSummary) || stringValue(fullStatus.summary) ||
    stringValue(status.summary) || stringValue(event.summary) || 'Scheduled'
}

const formatFrom = (event: JsonRecord): Match['format'] | null => {
  const eventClass = recordAt(event, 'class')
  const format = (stringValue(eventClass.eventType) || stringValue(eventClass.generalClassCard)).toLowerCase()
  if (format.includes('test')) return 'Test'
  if (format.includes('odi') || format.includes('one day')) return 'ODI'
  if (format.includes('t20')) return 'T20I'
  return null
}

const scoreFrom = (value: unknown): { runs: number; wickets: number; overs: string } | null => {
  const score = stringValue(value)
  const runsAndWickets = /^(\d+)(?:\/(\d+))?/.exec(score)
  if (!runsAndWickets) return null
  const overMatch = /\((\d+(?:\.\d+)?)\s*ov\b/i.exec(score)
  return {
    runs: Number(runsAndWickets[1]),
    wickets: Number(runsAndWickets[2] ?? 0),
    overs: overMatch?.[1] ?? '0'
  }
}

const runRateFor = (runs: number, overText: string): number => {
  const match = /^(\d+)(?:\.(\d))?$/.exec(overText)
  if (!match) return 0
  const balls = Number(match[1]) * 6 + Number(match[2] ?? 0)
  return balls === 0 ? 0 : Number((runs * 6 / balls).toFixed(2))
}

const inningsFrom = (event: JsonRecord): Innings[] => {
  const competitors = records(event.competitors)
  return competitors.flatMap(team => {
    const score = scoreFrom(team.score)
    if (!score) return []
    return [{
      team: stringValue(team.abbreviation) || stringValue(team.displayName),
      ...score,
      runRate: runRateFor(score.runs, score.overs)
    }]
  })
}

const matchFrom = (ref: EventRef): Match | null => {
  const teams = teamNames(ref.event)
  const format = formatFrom(ref.event)
  if (!format) return null
  return {
    id: `espn:${ref.seriesId}:${stringValue(ref.event.id)}`,
    series: ref.series,
    format,
    status: eventSummary(ref.event),
    live: eventState(ref.event) === 'in',
    venue: stringValue(ref.event.location),
    teams,
    innings: inningsFrom(ref.event)
  }
}

const fixtureFrom = (ref: EventRef): Fixture | null => {
  const teams = teamNames(ref.event)
  const startTime = isoDate(ref.event.date)
  if (!teams[0] || !teams[1] || !startTime) return null
  return {
    id: `espn:${ref.seriesId}:${stringValue(ref.event.id)}`,
    series: ref.series,
    teams,
    startTime,
    venue: stringValue(ref.event.location),
    scores: [
      stringValue(records(ref.event.competitors)[0]?.score),
      stringValue(records(ref.event.competitors)[1]?.score)
    ],
    status: eventSummary(ref.event),
    matchType: formatFrom(ref.event) ?? undefined,
    state: eventState(ref.event)
  }
}

const playerOfTheMatchFrom = (event: JsonRecord): string | undefined => {
  for (const competition of records(event.competitions)) {
    const featuredAthletes = records(recordAt(competition, 'status').featuredAthletes)
    const award = featuredAthletes.find(item =>
      /player of the match|player of the game|potm/i.test(
        `${stringValue(item.displayName)} ${stringValue(item.abbreviation)} ${stringValue(item.name)}`
      )
    )
    if (!award) continue
    const athlete = recordAt(award, 'athlete')
    const name = stringValue(athlete.displayName) || stringValue(athlete.fullName)
    if (name) return name
  }
  return undefined
}

const resultFrom = (ref: EventRef): Result | null => {
  const teams = teamNames(ref.event)
  const startDate = isoDate(ref.event.date)
  if (!teams[0] || !teams[1] || !startDate) return null
  const competitors = records(ref.event.competitors)
  const winner = stringValue(competitors.find(team =>
    team.winner === true || stringValue(team.winner).toLowerCase() === 'true'
  )?.displayName) ||
    (/drawn/i.test(eventSummary(ref.event)) ? 'Draw' : 'No result')
  return {
    id: `espn:${ref.seriesId}:${stringValue(ref.event.id)}`,
    series: ref.series,
    date: startDate,
    venue: stringValue(ref.event.location),
    teams,
    scores: [stringValue(competitors[0]?.score), stringValue(competitors[1]?.score)],
    winner,
    margin: eventSummary(ref.event),
    playerOfTheMatch: playerOfTheMatchFrom(ref.event)
  }
}

const matchIdParts = (id: string): { seriesId: string; eventId: string } | null => {
  const match = /^espn:([^:]+):([^:]+)$/.exec(id)
  return match ? { seriesId: match[1], eventId: match[2] } : null
}

const inningsNumber = (card: JsonRecord): number => numberValue(card.inningsNumber)
const cardPlayers = (card: JsonRecord): JsonRecord[] => records(card.playerDetails)
const numeric = (player: JsonRecord, ...keys: string[]): number => {
  for (const key of keys) {
    if (player[key] !== undefined && player[key] !== '') return numberValue(player[key])
  }
  return 0
}

const batterFrom = (player: JsonRecord): BatterScore | null => {
  const name = stringValue(player.playerName)
  if (!name) return null
  const runs = numeric(player, 'runs')
  const balls = numeric(player, 'ballsFaced')
  const dismissal = stringValue(player.dismissal)
  const hasBattingFigures = hasBattingFiguresFrom(player)
  const notOut = /\bnot out\b/i.test(dismissal) || (!dismissal && hasBattingFigures)
  return {
    name,
    dismissal,
    notOut,
    runs,
    balls,
    fours: numeric(player, 'fours'),
    sixes: numeric(player, 'sixes'),
    strikeRate: numeric(player, 'strikeRate') || (balls > 0 ? Number((runs * 100 / balls).toFixed(2)) : 0)
  }
}

const hasBattingFiguresFrom = (player: JsonRecord): boolean =>
  ['runs', 'ballsFaced', 'fours', 'sixes']
    .some(key => player[key] !== undefined && player[key] !== '')

const bowlerFrom = (player: JsonRecord): BowlerScore | null => {
  const name = stringValue(player.playerName)
  if (!name) return null
  const noBallsText = stringValue(player.nbw)
  const noBalls = numeric(player, 'noBalls', 'noballs') ||
    (/\d+nb/i.test(noBallsText) ? Number(/\d+/.exec(noBallsText)?.[0] ?? 0) : 0)
  return {
    name,
    overs: stringValue(player.overs) || '0',
    maidens: numeric(player, 'maidens'),
    runs: numeric(player, 'runs', 'conceded'),
    wickets: numeric(player, 'wickets'),
    noBalls,
    wides: numeric(player, 'wides'),
    economy: numeric(player, 'economy', 'economyRate')
  }
}

const extrasFrom = (value: unknown): number => {
  const numbers = stringValue(value).match(/\d+/g)
  return numbers?.reduce((total, item) => total + Number(item), 0) ?? 0
}

const ballsFromOvers = (value: unknown): number => {
  const match = /^(\d+)(?:\.(\d))?$/.exec(stringValue(value))
  return match ? Number(match[1]) * 6 + Number(match[2] ?? 0) : 0
}

const partnershipFrom = (card: JsonRecord): Partnership[] =>
  cardPlayers(card).flatMap(player => {
    const players = [stringValue(player.player1Name), stringValue(player.player2Name)].filter(Boolean)
    if (players.length === 0) return []
    return [{
      players,
      runs: numeric(player, 'partnershipRuns'),
      balls: ballsFromOvers(player.partnershipOvers)
    }]
  })

const scorecardFrom = (payload: unknown): Scorecard | null => {
  if (!isRecord(payload)) throw new Error('ESPN returned an invalid match summary response.')
  const cards = records(payload.matchcards)
  if (cards.length === 0) return null
  const byInnings = new Map<number, ScorecardInnings>()
  for (const card of cards) {
    const number = inningsNumber(card)
    if (!number) continue
    const innings = byInnings.get(number) ?? {
      inning: `${stringValue(card.teamName) || 'Team'} innings ${number}`,
      batting: [],
      bowling: [],
      extras: 0,
      total: 0,
      fallOfWickets: [],
      partnerships: []
    }
    const headline = stringValue(card.headline).toLowerCase()
    if (headline.includes('batting')) {
      for (const player of cardPlayers(card)) {
        const name = stringValue(player.playerName)
        if (!name) continue
        if (!stringValue(player.dismissal) && !hasBattingFiguresFrom(player)) {
          innings.didNotBat ??= []
          if (!innings.didNotBat.includes(name)) innings.didNotBat.push(name)
          continue
        }
        const batter = batterFrom(player)
        if (batter) innings.batting.push(batter)
      }
      innings.extras = extrasFrom(card.extras)
      innings.total = numeric(card, 'runs')
    } else if (headline.includes('bowling')) {
      innings.bowling.push(...cardPlayers(card).flatMap(player => {
        const bowler = bowlerFrom(player)
        return bowler ? [bowler] : []
      }))
    } else if (headline.includes('partnership')) {
      innings.partnerships?.push(...partnershipFrom(card))
    } else if (headline.includes('fall of wicket')) {
      innings.fallOfWickets?.push(...cardPlayers(card).map(player => stringValue(player.description)).filter(Boolean))
    }
    byInnings.set(number, innings)
  }
  return { innings: [...byInnings.entries()].sort(([a], [b]) => a - b).map(([, innings]) => innings) }
}

export class EspnProvider implements Provider {
  private cachedRefs: { expiresAt: number; refs: EventRef[] } | null = null
  private refsRequest: Promise<EventRef[]> | null = null

  private async refs(): Promise<EventRef[]> {
    if (this.cachedRefs && this.cachedRefs.expiresAt > Date.now()) return this.cachedRefs.refs
    if (this.refsRequest) return this.refsRequest
    this.refsRequest = requestJson(DISCOVERY_URL)
      .then(payload => {
        const refs = eventRefsFrom(payload)
        this.cachedRefs = { refs, expiresAt: Date.now() + INDEX_TTL_MS }
        return refs
      })
      .finally(() => {
        this.refsRequest = null
      })
    return this.refsRequest
  }

  async live(): Promise<Match[]> {
    return (await this.refs())
      .filter(ref => isInternational(ref.event) && eventState(ref.event) === 'in')
      .flatMap(ref => {
        const match = matchFrom(ref)
        return match ? [match] : []
      })
  }

  async fixtures(): Promise<Fixture[]> {
    return (await this.refs())
      .filter(ref => isInternational(ref.event) && eventState(ref.event) === 'pre')
      .flatMap(ref => {
        const fixture = fixtureFrom(ref)
        return fixture ? [fixture] : []
      })
  }

  async results(): Promise<Result[]> {
    return (await this.refs())
      .filter(ref => isInternational(ref.event) && eventState(ref.event) === 'post')
      .flatMap(ref => {
        const result = resultFrom(ref)
        return result ? [result] : []
      })
  }

  async match(id: string): Promise<Match | null> {
    const refs = await this.refs()
    const ref = refs.find(item => `espn:${item.seriesId}:${stringValue(item.event.id)}` === id && isInternational(item.event))
    return ref ? matchFrom(ref) : null
  }

  async scorecard(id: string): Promise<Scorecard | null> {
    const parts = matchIdParts(id)
    if (!parts) return null
    const url = `${SUMMARY_BASE_URL}/${encodeURIComponent(parts.seriesId)}/summary?event=${encodeURIComponent(parts.eventId)}`
    return scorecardFrom(await requestJson(url))
  }
}

export const espnInternals = {
  eventRefsFrom,
  isInternational,
  matchFrom,
  fixtureFrom,
  playerOfTheMatchFrom,
  resultFrom,
  scorecardFrom
}
