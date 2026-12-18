const flags: Record<string, string> = {
  afg: '🇦🇫',
  afghanistan: '🇦🇫',
  aus: '🇦🇺',
  australia: '🇦🇺',
  ban: '🇧🇩',
  bangladesh: '🇧🇩',
  eng: '🏴',
  england: '🏴',
  ind: '🇮🇳',
  india: '🇮🇳',
  ire: '🇮🇪',
  ireland: '🇮🇪',
  ned: '🇳🇱',
  netherlands: '🇳🇱',
  nz: '🇳🇿',
  'new zealand': '🇳🇿',
  pak: '🇵🇰',
  pka: '🇵🇰',
  pakistan: '🇵🇰',
  rsa: '🇿🇦',
  sa: '🇿🇦',
  'south africa': '🇿🇦',
  sla: '🇱🇰',
  sl: '🇱🇰',
  'sri lanka': '🇱🇰',
  zim: '🇿🇼',
  zimbabwe: '🇿🇼',
  scotland: '🏴',
  sco: '🏴',
  usa: '🇺🇸',
  'united states': '🇺🇸',
  uae: '🇦🇪',
  'united arab emirates': '🇦🇪',
  nepal: '🇳🇵',
  nep: '🇳🇵',
  oman: '🇴🇲',
  oma: '🇴🇲',
  namibia: '🇳🇦',
  nam: '🇳🇦',
  'papua new guinea': '🇵🇬',
  png: '🇵🇬',
  kenya: '🇰🇪',
  jersey: '🇯🇪',
  canada: '🇨🇦',
  italy: '🇮🇹',
  malaysia: '🇲🇾',
  uganda: '🇺🇬',
  rwanda: '🇷🇼'
}

const normalize = (team: string): string => {
  const country = team.replace(/\s*\[[A-Z-]+\]\s*$/, '').trim()
  const normalized = country.replace(/\s+(?:women|men)$/i, '').toLowerCase().replace(/[._-]/g, ' ').replace(/\s+/g, ' ').trim()
  const code = /\[([A-Z-]+)\]\s*$/.exec(team)?.[1]?.toLowerCase()
  return code && flags[code] ? code : normalized
}

export const flagForTeam = (team: string): string => flags[normalize(team)] ?? '🏏'

export default function CountryFlag({ team }: { team: string }) {
  const flag = flagForTeam(team)
  return <span role="img" aria-label={`${team} flag`} className="mr-1.5 inline-block" title={team}>{flag}</span>
}
