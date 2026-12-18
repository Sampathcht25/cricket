import { getApiErrorMessage, useGetResultsQuery } from '@/lib/api'
import FreshnessIndicator from '@/components/FreshnessIndicator'
import CountryFlag from '@/components/CountryFlag'

export default function Results() {
  const { data, error, isError, isFetching, isLoading, refetch } = useGetResultsQuery(undefined, {
    pollingInterval: 5 * 60_000,
    skipPollingIfUnfocused: true
  })

  return (
    <section>
      <header className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold dark:text-white">International Results</h1>
          <p className="mt-1 text-sm text-neutral-500">Completed men's and women's international matches</p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          disabled={isFetching}
          onClick={() => void refetch()}
          title="Refresh the local cache; upstream updates are server-managed."
        >
          {isFetching ? 'Checking…' : 'Refresh'}
        </button>
      </header>

      {data && (
        <p className="mb-4 text-xs text-neutral-500">
          {data.results.length} recent matches · <FreshnessIndicator updatedAt={data.updatedAt} stale={data.stale} />
        </p>
      )}
      {isError && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          Could not load results: {getApiErrorMessage(error)}
        </p>
      )}
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
      ) : data?.results.length ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {data.results.map(result => (
            <article key={result.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
              <div className="flex items-start justify-between gap-3 text-xs text-neutral-500">
                <span>{result.series || 'International cricket'}</span>
                <time dateTime={result.date}>{new Date(result.date).toLocaleDateString()}</time>
              </div>
              <div className="mt-4 space-y-3">
                {result.teams.map((team, index) => (
                  <div key={team} className="flex items-center justify-between gap-4">
                    <span className="font-semibold dark:text-white"><CountryFlag team={team} />{team}</span>
                    <span className="text-right font-semibold tabular-nums dark:text-white">{result.scores[index] || '—'}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-sm font-medium text-accent">{result.margin}</p>
              <p className="mt-1 text-xs text-neutral-500">
                {result.venue}{result.playerOfTheMatch ? ` · Player of the match: ${result.playerOfTheMatch}` : ''}
              </p>
            </article>
          ))}
        </div>
      ) : !isError ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700">
          <h2 className="font-semibold dark:text-white">No international results available</h2>
          <p className="mt-2 text-sm text-neutral-500">The server refreshes the results cache once an hour.</p>
        </div>
      ) : null}
    </section>
  )
}
