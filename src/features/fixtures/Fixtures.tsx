import { getApiErrorMessage, useGetFixturesQuery } from '@/lib/api'
import FreshnessIndicator from '@/components/FreshnessIndicator'
import CountryFlag from '@/components/CountryFlag'

const formatStartTime = (value: string): string => {
  if (!value) return ''
  const utcValue = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`
  const date = new Date(utcValue)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export default function Fixtures() {
  const { data, error, isError, isFetching, isLoading, refetch } = useGetFixturesQuery(undefined, {
    pollingInterval: 5 * 60_000,
    skipPollingIfUnfocused: true
  })

  return (
    <section>
      <header className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold dark:text-white">International Fixtures</h1>
          <p className="mt-1 text-sm text-neutral-500">
            India, Australia, England, South Africa, New Zealand, Sri Lanka, Pakistan and Bangladesh
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
          disabled={isFetching}
          onClick={() => void refetch()}
          title="Refresh the local cache; upstream updates are server-managed."
        >
          {isFetching ? 'Loading…' : 'Refresh'}
        </button>
      </header>

      {isError && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          Could not load fixtures: {getApiErrorMessage(error)}
        </p>
      )}
      {data && (
        <p className="mb-4 text-xs text-neutral-500">
          {data.fixtures.length} upcoming or in-progress matches
          {' · '}
          <FreshnessIndicator updatedAt={data.updatedAt} stale={data.stale} />
        </p>
      )}

      {isLoading ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-40 animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
          ))}
        </div>
      ) : data?.fixtures.length ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {data.fixtures.map(fixture => {
            const startTime = formatStartTime(fixture.startTime)
            return (
              <article
                key={fixture.id}
                className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10"
              >
                <div className="flex items-start justify-between gap-3 text-xs text-neutral-500">
                  <span>{fixture.series || 'International cricket'}</span>
                  {fixture.state && /^(live|in)$/i.test(fixture.state) && (
                    <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 font-semibold text-white">LIVE</span>
                  )}
                </div>
                <div className="mt-4 space-y-3">
                  {fixture.teams.map((team, index) => (
                    <div key={team} className="flex items-center justify-between gap-4">
                      <span className="font-semibold dark:text-white"><CountryFlag team={team} />{team}</span>
                      <span className="text-right font-semibold tabular-nums dark:text-white">
                        {fixture.scores?.[index] || <span className="font-normal text-neutral-400">—</span>}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-sm font-medium text-accent">{fixture.status}</p>
                <div className="mt-1 flex justify-between gap-3 text-xs text-neutral-500">
                  <span>{fixture.matchType ? fixture.matchType.toUpperCase() : 'International'}</span>
                  {startTime && <time dateTime={fixture.startTime}>{startTime}</time>}
                </div>
              </article>
            )
          })}
        </div>
      ) : !isError ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700">
          <h2 className="font-semibold dark:text-white">No fixtures found for these teams</h2>
          <p className="mt-2 text-sm text-neutral-500">Check back later for upcoming or in-progress international matches.</p>
        </div>
      ) : null}
    </section>
  )
}
