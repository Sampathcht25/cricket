import type { Fixture, Match, Result, Scorecard } from './types'
import { PersistentCache, type CachedValue } from './persistentCache'
import { ChainProvider } from './providers/chain'

const intervalFromEnv = (name: string, fallback: number): number => {
  const raw = process.env[name]
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 1_000) {
    throw new Error(`${name} must be an integer of at least 1000 milliseconds.`)
  }
  return value
}

const LIVE_INTERVAL_MS = intervalFromEnv('CRICKET_LIVE_POLL_MS', 60_000)
const IDLE_LIVE_INTERVAL_MS = intervalFromEnv('CRICKET_IDLE_POLL_MS', 10 * 60_000)
const LIST_INTERVAL_MS = intervalFromEnv('CRICKET_LIST_POLL_MS', 6 * 60 * 60_000)
const SCORECARD_INTERVAL_MS = intervalFromEnv('CRICKET_SCORECARD_POLL_MS', 30_000)
const MATCH_INTERVAL_MS = intervalFromEnv('CRICKET_MATCH_POLL_MS', 60_000)

const errorText = (error: unknown): string => error instanceof Error ? error.message : String(error)

export interface MatchResponse {
  match: Match | null
  source: string | null
  updatedAt: number
  stale: boolean
  loading: boolean
}

export interface ScorecardResponse {
  scorecard: Scorecard | null
  source: string | null
  updatedAt: number
  stale: boolean
  loading: boolean
}

export class CricketPoller {
  private liveTimer: ReturnType<typeof setTimeout> | null = null
  private readonly listTimers = new Map<'fixtures' | 'results', ReturnType<typeof setTimeout>>()
  private readonly inFlight = new Set<string>()
  private readonly notFoundUntil = new Map<string, number>()
  private readonly queuedMatches = new Set<string>()
  private readonly queuedScorecards = new Set<string>()
  private queueTimer: ReturnType<typeof setTimeout> | null = null
  private readonly lastAttemptAt = new Map<string, number>()

  constructor(private readonly cache: PersistentCache, private readonly chain: ChainProvider) {}

  async start(): Promise<void> {
    await this.cache.load()
    this.scheduleLivePoll()
    this.scheduleListPoll('fixtures')
    this.scheduleListPoll('results')
  }

  stop(): void {
    if (this.liveTimer) clearTimeout(this.liveTimer)
    if (this.queueTimer) clearTimeout(this.queueTimer)
    for (const timer of this.listTimers.values()) clearTimeout(timer)
    this.liveTimer = null
    this.queueTimer = null
    this.listTimers.clear()
  }

  live(): CachedValue<Match[]> | null {
    return this.cache.get<Match[]>('live')
  }

  fixtures(): CachedValue<Fixture[]> | null {
    return this.cache.get<Fixture[]>('fixtures')
  }

  results(): CachedValue<Result[]> | null {
    return this.cache.get<Result[]>('results')
  }

  match(id: string): MatchResponse {
    const liveEntry = this.live()
    const liveMatch = liveEntry?.data.find(match => match.id === id) ?? null
    if (liveMatch) {
      return {
        match: liveMatch,
        source: liveEntry?.source ?? null,
        updatedAt: liveEntry?.updatedAt ?? 0,
        stale: liveEntry?.stale ?? true,
        loading: false
      }
    }
    const cachedMatch = this.cache.get<Match | null>(`match:${id}`)
    if (cachedMatch?.data) {
      if (Date.now() - cachedMatch.updatedAt >= MATCH_INTERVAL_MS) this.queueMatch(id)
      return {
        match: cachedMatch.data,
        source: cachedMatch.source,
        updatedAt: cachedMatch.updatedAt,
        stale: cachedMatch.stale,
        loading: false
      }
    }
    this.queueMatch(id)
    return {
      match: null,
      source: cachedMatch?.source ?? null,
      updatedAt: cachedMatch?.updatedAt ?? 0,
      stale: cachedMatch?.stale ?? false,
      loading: true
    }
  }

  scorecard(id: string): ScorecardResponse {
    const cached = this.cache.get<Scorecard | null>(`scorecard:${id}`)
    const expired = Boolean(cached && Date.now() - cached.updatedAt >= SCORECARD_INTERVAL_MS)
    if (!cached || cached.stale || expired) {
      if (cached && expired && !cached.stale) void this.markStale(`scorecard:${id}`)
      this.queueScorecard(id)
    }
    return cached
      ? {
        scorecard: cached.data,
        source: cached.source,
        updatedAt: cached.updatedAt,
        stale: cached.stale || expired,
        loading: false
      }
      : { scorecard: null, source: null, updatedAt: 0, stale: false, loading: true }
  }

  health(): { providers: ReturnType<ChainProvider['health']>; cache: Record<string, number | null> } {
    return {
      providers: this.chain.health(),
      cache: {
        liveUpdatedAt: this.live()?.updatedAt ?? null,
        fixturesUpdatedAt: this.fixtures()?.updatedAt ?? null,
        resultsUpdatedAt: this.results()?.updatedAt ?? null
      }
    }
  }

  private scheduleLivePoll(): void {
    const hasLiveMatch = this.live()?.data.some(match => match.live) ?? false
    const interval = hasLiveMatch ? LIVE_INTERVAL_MS : IDLE_LIVE_INTERVAL_MS
    const cached = this.live()
    const nextAllowedAt = Math.max(
      cached?.updatedAt ? cached.updatedAt + interval : 0,
      (this.lastAttemptAt.get('live') ?? 0) + interval
    )
    const delay = Math.max(0, nextAllowedAt - Date.now())
    if (cached && delay === 0) void this.markStale('live')
    this.liveTimer = setTimeout(() => {
      void this.refreshLive().finally(() => this.scheduleLivePoll())
    }, delay)
  }

  private scheduleListPoll(kind: 'fixtures' | 'results'): void {
    const cached = kind === 'fixtures' ? this.fixtures() : this.results()
    const nextAllowedAt = Math.max(
      cached?.updatedAt ? cached.updatedAt + LIST_INTERVAL_MS : 0,
      (this.lastAttemptAt.get(kind) ?? 0) + LIST_INTERVAL_MS
    )
    const delay = Math.max(0, nextAllowedAt - Date.now())
    if (cached && delay === 0) void this.markStale(kind)
    const timer = setTimeout(() => {
      void this.refreshList(kind).finally(() => this.scheduleListPoll(kind))
    }, delay)
    this.listTimers.set(kind, timer)
  }

  private async refreshLive(): Promise<void> {
    if (this.inFlight.has('live')) return
    this.inFlight.add('live')
    this.lastAttemptAt.set('live', Date.now())
    try {
      const prior = this.cache.get<Match[]>('live')
      const matches = prior
        ? await this.chain.fetchWithoutMock('live', provider => provider.live(), value => value.length === 0)
        : await this.chain.live()
      await this.cache.set('live', {
        data: matches,
        source: this.chain.sourceFor('live') ?? 'unknown',
        updatedAt: Date.now(),
        stale: false
      })
    } catch (error) {
      console.error(`Cricket live poll failed: ${errorText(error)}`)
      await this.markStale('live')
    } finally {
      this.inFlight.delete('live')
    }
  }

  private async refreshList(kind: 'fixtures' | 'results'): Promise<void> {
    if (this.inFlight.has(kind)) return
    this.inFlight.add(kind)
    this.lastAttemptAt.set(kind, Date.now())
    try {
      const prior = this.cache.get<Fixture[] | Result[]>(kind)
      const data = kind === 'fixtures'
        ? prior
          ? await this.chain.fetchWithoutMock('fixtures', provider => provider.fixtures(), value => value.length === 0)
          : await this.chain.fixtures()
        : prior
          ? await this.chain.fetchWithoutMock('results', provider => provider.results(), value => value.length === 0)
          : await this.chain.results()
      await this.cache.set(kind, {
        data,
        source: this.chain.sourceFor(kind) ?? 'unknown',
        updatedAt: Date.now(),
        stale: false
      })
    } catch (error) {
      console.error(`Cricket ${kind} poll failed: ${errorText(error)}`)
      await this.markStale(kind)
    } finally {
      this.inFlight.delete(kind)
    }
  }

  private queueMatch(id: string): void {
    const key = `match:${id}`
    if (
      this.inFlight.has(key) ||
      (this.notFoundUntil.get(id) ?? 0) > Date.now() ||
      Date.now() - (this.lastAttemptAt.get(key) ?? 0) < MATCH_INTERVAL_MS
    ) return
    this.queuedMatches.add(id)
    this.scheduleQueueWork()
  }

  private queueScorecard(id: string): void {
    const key = `scorecard:${id}`
    if (this.inFlight.has(key) || Date.now() - (this.lastAttemptAt.get(key) ?? 0) < SCORECARD_INTERVAL_MS) return
    this.queuedScorecards.add(id)
    this.scheduleQueueWork()
  }

  private scheduleQueueWork(): void {
    if (this.queueTimer) return
    this.queueTimer = setTimeout(() => {
      this.queueTimer = null
      const matches = [...this.queuedMatches]
      const scorecards = [...this.queuedScorecards]
      this.queuedMatches.clear()
      this.queuedScorecards.clear()
      for (const id of matches) this.refreshMatch(id)
      for (const id of scorecards) this.refreshScorecard(id)
    }, 0)
  }

  private refreshMatch(id: string): void {
    const key = `match:${id}`
    if (this.inFlight.has(key)) return
    this.inFlight.add(key)
    this.lastAttemptAt.set(key, Date.now())
    void this.chain.match(id).then(async match => {
      if (!match) {
        this.notFoundUntil.set(id, Date.now() + 30_000)
        return
      }
      await this.cache.set(key, {
        data: match,
        source: this.chain.sourceFor('match') ?? 'unknown',
        updatedAt: Date.now(),
        stale: false
      })
    }).catch(async error => {
      console.error(`Cricket match refresh failed for ${id}: ${errorText(error)}`)
      await this.markStale(key)
    }).finally(() => this.inFlight.delete(key))
  }

  private refreshScorecard(id: string): void {
    const key = `scorecard:${id}`
    if (this.inFlight.has(key)) return
    this.inFlight.add(key)
    this.lastAttemptAt.set(key, Date.now())
    void this.chain.scorecard(id).then(async scorecard => {
      await this.cache.set(key, {
        data: scorecard,
        source: this.chain.sourceFor('scorecard') ?? 'unknown',
        updatedAt: Date.now(),
        stale: false
      })
    }).catch(async error => {
      console.error(`Cricket scorecard refresh failed for ${id}: ${errorText(error)}`)
      await this.markStale(key)
    }).finally(() => this.inFlight.delete(key))
  }

  private async markStale(key: string): Promise<void> {
    try {
      await this.cache.markStale(key)
    } catch (error) {
      console.error(`Could not persist stale cricket cache entry "${key}": ${errorText(error)}`)
    }
  }
}
