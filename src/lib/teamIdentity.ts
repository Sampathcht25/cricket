import type { Innings } from './api'

const aliases: Record<string, string> = {
  afghanistan: 'afghanistan',
  afg: 'afghanistan',
  australia: 'australia',
  aus: 'australia',
  bangladesh: 'bangladesh',
  ban: 'bangladesh',
  england: 'england',
  eng: 'england',
  india: 'india',
  ind: 'india',
  ireland: 'ireland',
  ire: 'ireland',
  'new zealand': 'new zealand',
  nz: 'new zealand',
  pakistan: 'pakistan',
  pak: 'pakistan',
  pka: 'pakistan',
  'south africa': 'south africa',
  rsa: 'south africa',
  sa: 'south africa',
  'sri lanka': 'sri lanka',
  sla: 'sri lanka',
  sl: 'sri lanka',
  'west indies': 'west indies',
  wi: 'west indies',
  zimbabwe: 'zimbabwe',
  zim: 'zimbabwe'
}

export const teamIdentity = (team: string): string => {
  const normalized = team
    .trim()
    .replace(/\s+(?:(?:\d+(?:st|nd|rd|th)\s+)?innings(?:\s+\d+)?)$/i, '')
    .replace(/\s+(?:women|men)$/i, '')
    .toLowerCase()
    .replace(/[._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return aliases[normalized] ?? normalized
}

export const inningsForTeam = (innings: Innings[], team: string): Innings[] => {
  const identity = teamIdentity(team)
  return innings.filter(inning => teamIdentity(inning.team) === identity)
}
