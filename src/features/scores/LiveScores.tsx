import { getApiErrorMessage, useGetLiveScoresQuery } from '@/lib/api'
import { MatchCard, Skeleton } from '@/components/MatchCard'
import FreshnessIndicator from '@/components/FreshnessIndicator'
export default function LiveScores() {
  const { data, error, isLoading, isError, refetch, isFetching } = useGetLiveScoresQuery(undefined, {
    pollingInterval: 30_000,
    skipPollingIfUnfocused: true
  })
  return (
    <section>
      <header className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold dark:text-white">International Live Scores</h1>
          <p className="mt-1 text-sm text-neutral-500">International matches · scores refreshed by the server</p>
        </div>
        <div className="flex items-center gap-3">
          {data?.source === 'mock' && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              Demo data
            </span>
          )}
          {data && <span className="text-xs"><FreshnessIndicator updatedAt={data.updatedAt} stale={data.stale} /></span>}
          <button
            type="button"
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
            disabled={isFetching}
            onClick={() => void refetch()}
            title="Refresh the local server cache; upstream polling is server-managed."
          >
            {isFetching ? 'Checking…' : 'Refresh'}
          </button>
        </div>
      </header>
      {data?.source === 'mock' && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Demo data is being used because no configured live source returned scores. Check <code>/api/health</code>
          {' '}and the server logs; set <code>CRICKET_PROVIDERS=mock</code> only when you want offline demo data.
        </div>
      )}
      {isError && !data && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <p>{getApiErrorMessage(error)}</p>
          <button className="mt-2 underline" onClick={() => void refetch()}>Retry</button>
        </div>
      )}
      {isError && data && (
        <p role="status" className="mb-4 text-sm text-amber-700 dark:text-amber-300">
          Could not reach the local API; showing its last response.
        </p>
      )}
      {isLoading ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} />)}
        </div>
      ) : data?.matches.length ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {data.matches.map(match => <MatchCard key={match.id} m={match} />)}
        </div>
      ) : !isError ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700">
          <h2 className="font-semibold dark:text-white">No international matches live right now</h2>
          <p className="mt-2 text-sm text-neutral-500">This page shows ongoing international matches only. Check back when play begins.</p>
        </div>
      ) : null}
    </section>
  )
}
