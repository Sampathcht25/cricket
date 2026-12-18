import type { Fixture, Match, Provider, Result } from '../types'
const base = (): Match[] => [
  { id: '1', series: 'India tour of Australia', format: 'T20I', status: 'Live — IND need 41 off 24', live: true, venue: 'MCG, Melbourne', toss: 'AUS won, chose to bat',
    teams: ['Australia', 'India'], innings: [{ team: 'AUS', runs: 186, wickets: 6, overs: '20.0', runRate: 9.3 }, { team: 'IND', runs: 146, wickets: 4, overs: '16.0', runRate: 9.1 }] },
  { id: '2', series: 'The Ashes', format: 'Test', status: 'Day 2: Stumps', live: false, venue: 'Lord\'s, London', teams: ['England', 'Australia'],
    innings: [{ team: 'ENG', runs: 312, wickets: 7, overs: '88.0', runRate: 3.5 }] }
]
export const mock: Provider = {
  async live() { return base().map(m => m.live ? { ...m, innings: m.innings.map(i => ({ ...i, runs: i.runs + Math.floor(Math.random() * 3) })) } : m) },
  async fixtures(): Promise<Fixture[]> { return [] },
  async results(): Promise<Result[]> { return [] },
  async match(id) { return base().find(m => m.id === id) ?? null },
  async scorecard() { return null }
}
