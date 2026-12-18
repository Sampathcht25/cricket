import type { Provider, ProviderHealth } from '../types'

export interface NamedProvider {
  name: string
  provider: Provider
}

type DataMethod = 'live' | 'fixtures' | 'results' | 'match' | 'scorecard'

interface CircuitState {
  failures: number
  lastSuccessAt: number | null
  lastError: string | null
  circuitOpenUntil: number | null
  lastCallAt: number
  tail: Promise<void>
}

const stateFor = (): CircuitState => ({
  failures: 0,
  lastSuccessAt: null,
  lastError: null,
  circuitOpenUntil: null,
  lastCallAt: 0,
  tail: Promise.resolve()
})

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export class ChainProvider implements Provider {
  private readonly states = new Map<string, CircuitState>()
  private readonly selected = new Map<DataMethod, string>()

  constructor(
    private readonly providers: NamedProvider[],
    private readonly minimumIntervalMs = 1_000,
    private readonly failuresBeforeOpen = 3,
    private readonly cooldownMs = 60_000
  ) {
    for (const { name } of providers) this.states.set(name, stateFor())
    if (providers.length === 0) throw new Error('Configure at least one provider in CRICKET_PROVIDERS.')
  }

  private async call<T>(
    method: DataMethod,
    invoke: (provider: Provider) => Promise<T>,
    empty: (value: T) => boolean,
    id?: string,
    allowMockFallback = true
  ): Promise<T> {
    const errors: string[] = []
    let lastEmpty: T | undefined
    let providerFailed = false
    const hasRealProvider = this.providers.some(item => item.name !== 'mock')

    for (const item of this.providers) {
      if (!allowMockFallback && hasRealProvider && item.name === 'mock') continue
      const state = this.states.get(item.name)
      if (!state) continue
      const now = Date.now()
      if (state.circuitOpenUntil !== null && state.circuitOpenUntil > now) {
        errors.push(`${item.name}: circuit open until ${new Date(state.circuitOpenUntil).toISOString()}`)
        providerFailed = true
        continue
      }
      if (state.circuitOpenUntil !== null) state.circuitOpenUntil = null

      const run = async (): Promise<T> => {
        const wait = Math.max(0, state.lastCallAt + this.minimumIntervalMs - Date.now())
        if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
        state.lastCallAt = Date.now()
        return invoke(item.provider)
      }
      const operation = state.tail.then(run, run)
      state.tail = operation.then(() => undefined, () => undefined)

      try {
        const value = await operation
        if (empty(value)) {
          state.failures = 0
          state.lastError = null
          state.circuitOpenUntil = null
          state.lastSuccessAt = Date.now()
          lastEmpty = value
          this.selected.set(method, item.name)
          continue
        }
        state.failures = 0
        state.lastError = null
        state.circuitOpenUntil = null
        state.lastSuccessAt = Date.now()
        this.selected.set(method, item.name)
        return value
      } catch (error) {
        providerFailed = true
        state.failures += 1
        state.lastError = describeError(error)
        state.circuitOpenUntil = state.failures >= this.failuresBeforeOpen
          ? Date.now() + this.cooldownMs
          : null
        errors.push(`${item.name}: ${state.lastError}`)
      }
    }

    if (lastEmpty !== undefined && !providerFailed) return lastEmpty
    throw new Error(`All configured cricket providers failed for ${method}${id ? ` ${id}` : ''}: ${errors.join('; ')}`)
  }

  async live(): Promise<Awaited<ReturnType<Provider['live']>>> {
    return this.call('live', provider => provider.live(), value => value.length === 0)
  }

  async fixtures(): Promise<Awaited<ReturnType<Provider['fixtures']>>> {
    return this.call('fixtures', provider => provider.fixtures(), value => value.length === 0)
  }

  async results(): Promise<Awaited<ReturnType<Provider['results']>>> {
    return this.call('results', provider => provider.results(), value => value.length === 0)
  }

  async match(id: string): Promise<Awaited<ReturnType<Provider['match']>>> {
    return this.call('match', provider => provider.match(id), value => value === null, id)
  }

  async scorecard(id: string): Promise<Awaited<ReturnType<Provider['scorecard']>>> {
    return this.call('scorecard', provider => provider.scorecard(id), value => value === null, id)
  }

  async fetchWithoutMock<T>(
    method: Exclude<DataMethod, 'match' | 'scorecard'>,
    invoke: (provider: Provider) => Promise<T>,
    empty: (value: T) => boolean
  ): Promise<T> {
    return this.call(method, invoke, empty, undefined, false)
  }

  sourceFor(method: DataMethod): string | null {
    return this.selected.get(method) ?? null
  }

  health(): ProviderHealth[] {
    const now = Date.now()
    return this.providers.map(({ name }) => {
      const state = this.states.get(name) ?? stateFor()
      const open = state.circuitOpenUntil !== null && state.circuitOpenUntil > now
      return {
        name,
        state: open ? 'open' : state.failures === 0
          ? (state.lastSuccessAt === null ? 'unavailable' : 'healthy')
          : 'degraded',
        failures: state.failures,
        lastSuccessAt: state.lastSuccessAt,
        circuitOpenUntil: state.circuitOpenUntil,
        lastError: state.lastError
      }
    })
  }
}
