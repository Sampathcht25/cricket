export interface Innings { team: string; runs: number; wickets: number; overs: string; runRate: number }
export interface BatterScore {
  name: string
  dismissal: string
  notOut?: boolean
  runs: number
  balls: number
  fours: number
  sixes: number
  strikeRate: number
}
export interface BowlerScore {
  name: string
  overs: string
  maidens: number
  runs: number
  wickets: number
  noBalls: number
  wides: number
  economy: number
}
export interface ScorecardInnings {
  inning: string
  batting: BatterScore[]
  didNotBat?: string[]
  bowling: BowlerScore[]
  extras: number
  total: number
  fallOfWickets?: string[]
  partnerships?: Partnership[]
}
export interface Partnership {
  players: string[]
  runs: number
  balls?: number
}
export interface Scorecard {
  innings: ScorecardInnings[]
}
export interface Match {
  id: string; series: string; format: 'Test' | 'ODI' | 'T20I'; status: string; live: boolean
  venue: string; toss?: string; teams: [string, string]; innings: Innings[]
}
export interface Fixture {
  id: string
  series: string
  teams: [string, string]
  startTime: string
  venue: string
  scores?: [string, string]
  status?: string
  matchType?: string
  dateTimeGMT?: string
  state?: string
}
export interface Result {
  id: string
  series: string
  date: string
  venue: string
  teams: [string, string]
  scores: [string, string]
  winner: string
  margin: string
  playerOfTheMatch?: string
}
export interface Provider {
  live(): Promise<Match[]>
  fixtures(): Promise<Fixture[]>
  results(): Promise<Result[]>
  match(id: string): Promise<Match | null>
  scorecard(id: string): Promise<Scorecard | null>
}
export interface ProviderHealth {
  name: string
  state: 'healthy' | 'degraded' | 'open' | 'unavailable'
  failures: number
  lastSuccessAt: number | null
  circuitOpenUntil: number | null
  lastError: string | null
}
