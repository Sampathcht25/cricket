import type { Match } from '@/lib/api'
import { selectMatch, toggleFavoriteTeam } from '@/lib/appSlice'
import { useAppDispatch, useAppSelector } from '@/lib/hooks'
import { inningsForTeam } from '@/lib/teamIdentity'
import CountryFlag from './CountryFlag'
export const MatchCard = ({ m }: { m: Match }) => {
  const dispatch = useAppDispatch()
  const favTeams = useAppSelector(state => state.app.favoriteTeams)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => dispatch(selectMatch(m.id))}
      onKeyDown={event => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          dispatch(selectMatch(m.id))
        }
      }}
      className="w-full cursor-pointer rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md dark:bg-neutral-900 dark:ring-white/10"
    >
      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span>{m.series} · {m.format}</span>
        {m.live && <span className="rounded-full bg-red-600 px-2 py-0.5 font-semibold text-white">LIVE</span>}
      </div>
      <div className="mt-3 space-y-2">
        {m.teams.map(t => {
          const innings = inningsForTeam(m.innings, t)
          return (
            <div key={t} className="flex items-center justify-between">
              <button
                type="button"
                className="font-medium dark:text-white"
                onClick={event => {
                  event.stopPropagation()
                  dispatch(toggleFavoriteTeam(t))
                }}
              >
                <CountryFlag team={t} />{favTeams.includes(t) ? '★ ' : ''}{t}
              </button>
              <span className="text-right tabular-nums dark:text-white">
                {innings.length ? innings.map(inn => (
                  <span key={`${inn.team}-${inn.overs}`} className="block">
                    {inn.runs}/{inn.wickets} <span className="text-xs text-neutral-500">({inn.overs}) RR {inn.runRate.toFixed(2)}</span>
                  </span>
                )) : <span aria-label="Score not available" className="text-neutral-400">—</span>}
              </span>
            </div>)
        })}
      </div>
      <p className="mt-3 text-sm font-medium text-accent">{m.status}</p>
      {m.venue && <p className="mt-1 text-xs text-neutral-500">{m.venue}</p>}
    </div>
  )
}
export const Skeleton = () => <div className="h-32 animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
