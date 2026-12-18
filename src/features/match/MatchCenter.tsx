import { getApiErrorMessage, useGetMatchQuery, useGetScorecardQuery } from '@/lib/api'
import { selectMatch } from '@/lib/appSlice'
import { useAppDispatch } from '@/lib/hooks'
import FreshnessIndicator from '@/components/FreshnessIndicator'
import CountryFlag from '@/components/CountryFlag'
export default function MatchCenter({ id }: { id: string }) {
  const dispatch = useAppDispatch()
  const {
    data: matchResponse,
    isLoading: isMatchLoading,
    error: matchError
  } = useGetMatchQuery(id, { pollingInterval: 30_000, skipPollingIfUnfocused: true })
  const m = matchResponse?.match
  const scorecardQuery = useGetScorecardQuery(id, {
    skip: !m,
    pollingInterval: 10_000,
    skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true
  })
  const scorecardErrorMessage = getApiErrorMessage(scorecardQuery.error)
  if (matchError && !m && !isMatchLoading) {
    return (
      <div role="alert" className="space-y-3">
        <button onClick={() => dispatch(selectMatch(null))} className="text-accent">‹ Back</button>
        <p>{getApiErrorMessage(matchError)}</p>
      </div>
    )
  }
  if (!m) return <div role="status" className="h-40 animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
  const scorecard = scorecardQuery.data?.scorecard
  const scorecardLoading = scorecardQuery.isLoading || scorecardQuery.data?.loading === true
  const scorecardUnavailable = Boolean(scorecardQuery.data && !scorecardQuery.data.loading && !scorecard)
  return (
    <div className="space-y-4 dark:text-white">
      <button onClick={() => dispatch(selectMatch(null))} className="text-accent">‹ Back</button>
      <h1 className="text-2xl font-bold">
        <CountryFlag team={m.teams[0]} />{m.teams[0]} vs <CountryFlag team={m.teams[1]} />{m.teams[1]}
      </h1>
      <p className="text-neutral-500">{m.series} · {m.format} · {m.venue}</p>
      {m.toss && <p>Toss: {m.toss}</p>}
      <p className="text-accent">{m.status}</p>
      {matchResponse && (
        <p className="text-xs"><FreshnessIndicator updatedAt={matchResponse.updatedAt} stale={matchResponse.stale} /></p>
      )}
      <section aria-label="Innings scores" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
        <h2 className="font-semibold">Live innings scores</h2>
        {m.innings.length ? (
          <div className="mt-3 divide-y divide-neutral-200 dark:divide-neutral-800">
            {m.innings.map((innings, index) => (
              <div key={`${innings.team}-${index}`} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="font-medium"><CountryFlag team={innings.team} />{innings.team}</p>
                  <p className="text-sm text-neutral-500">{innings.overs} overs</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-semibold tabular-nums">{innings.runs}/{innings.wickets}</p>
                  <p className="text-sm text-neutral-500">Run rate {innings.runRate.toFixed(2)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-neutral-500">Innings scores are not available yet.</p>
        )}
      </section>
      <section aria-label="Batting and bowling scorecard" className="space-y-5 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
        <div>
          <h2 className="text-lg font-semibold">Batting &amp; bowling scorecard</h2>
          <p className="mt-1 text-sm text-neutral-500">Player-by-player figures from the selected cricket source</p>
        </div>
        {scorecardLoading && (
          <p role="status" className="text-sm text-neutral-500">Loading batting and bowling details…</p>
        )}
        {scorecardUnavailable && (
          <div role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="font-medium">A player scorecard is not available from the active source yet.</p>
            <p className="mt-1">
              Your innings totals remain available; the scorecard will appear if the source provides it.
            </p>
          </div>
        )}
        {scorecardQuery.isError && !scorecardUnavailable && (
          <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
            <p>{scorecardErrorMessage}</p>
            <button type="button" className="mt-2 underline" onClick={() => void scorecardQuery.refetch()}>
              Retry scorecard
            </button>
          </div>
        )}
        {scorecardQuery.data && (
          <p className="text-xs">
            <FreshnessIndicator updatedAt={scorecardQuery.data.updatedAt} stale={scorecardQuery.data.stale} />
          </p>
        )}
        {scorecard?.innings.map((innings, index) => (
          <div key={`${innings.inning}-${index}`} className="space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2 dark:border-neutral-700">
              <h3 className="font-semibold">{innings.inning}</h3>
              <span className="font-semibold tabular-nums">{innings.total} runs</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <caption className="mb-2 text-left font-medium text-neutral-500">Batting</caption>
                <thead className="text-xs text-neutral-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Batter</th>
                    <th className="px-2 py-2 font-medium">Dismissal</th>
                    <th className="px-2 py-2 text-right font-medium">R</th>
                    <th className="px-2 py-2 text-right font-medium">B</th>
                    <th className="px-2 py-2 text-right font-medium">4s</th>
                    <th className="px-2 py-2 text-right font-medium">6s</th>
                    <th className="py-2 pl-2 text-right font-medium">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {innings.batting.map((batter, batterIndex) => (
                    <tr
                      key={`${batter.name}-${batterIndex}`}
                      className={batter.notOut ? 'bg-emerald-50/80 dark:bg-emerald-950/30' : ''}
                    >
                      <td className="py-2 pr-3 font-medium">
                        {batter.name}
                        {batter.notOut && <span className="ml-0.5 font-bold text-emerald-600 dark:text-emerald-400" aria-label="not out">*</span>}
                      </td>
                      <td className="px-2 py-2 text-neutral-500">{batter.dismissal}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{batter.runs}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{batter.balls}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{batter.fours}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{batter.sixes}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{batter.strikeRate.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {innings.didNotBat && innings.didNotBat.length > 0 && (
              <p className="text-sm text-neutral-500">
                <span className="font-medium text-neutral-700 dark:text-neutral-300">Did not bat: </span>
                {innings.didNotBat.join(', ')}
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <caption className="mb-2 text-left font-medium text-neutral-500">Bowling</caption>
                <thead className="text-xs text-neutral-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Bowler</th>
                    <th className="px-2 py-2 text-right font-medium">O</th>
                    <th className="px-2 py-2 text-right font-medium">M</th>
                    <th className="px-2 py-2 text-right font-medium">R</th>
                    <th className="px-2 py-2 text-right font-medium">W</th>
                    <th className="px-2 py-2 text-right font-medium">WD</th>
                    <th className="px-2 py-2 text-right font-medium">NB</th>
                    <th className="py-2 pl-2 text-right font-medium">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {innings.bowling.map((bowler, bowlerIndex) => (
                    <tr key={`${bowler.name}-${bowlerIndex}`}>
                      <td className="py-2 pr-3 font-medium">{bowler.name}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{bowler.overs}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{bowler.maidens}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{bowler.runs}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{bowler.wickets}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{bowler.wides}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{bowler.noBalls}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{bowler.economy.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-neutral-500">Extras: {innings.extras}</p>
            {innings.fallOfWickets && innings.fallOfWickets.length > 0 && (
              <p className="text-sm text-neutral-500">Fall of wickets: {innings.fallOfWickets.join(', ')}</p>
            )}
            {innings.partnerships && innings.partnerships.length > 0 && (
              <div>
                <h4 className="text-sm font-medium">Partnerships</h4>
                <ul className="mt-1 space-y-1 text-sm text-neutral-500">
                  {innings.partnerships.map((partnership, partnershipIndex) => (
                    <li key={`${partnership.players.join('-')}-${partnershipIndex}`}>
                      {partnership.players.join(' & ')} — {partnership.runs} runs
                      {partnership.balls ? ` (${partnership.balls} balls)` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
        {scorecard && scorecard.innings.length === 0 && (
          <p className="text-sm text-neutral-500">The provider has no batting or bowling entries for this match yet.</p>
        )}
      </section>
    </div>
  )
}
