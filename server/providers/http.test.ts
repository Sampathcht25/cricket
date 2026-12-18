import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestJson } from './http'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('upstream HTTP cache controls', () => {
  it('bypasses intermediary caches when refreshing live scorecards', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ ok: true })
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(requestJson('https://example.test/scorecard')).resolves.toEqual({ ok: true })

    const [, options] = fetchMock.mock.calls[0]
    expect(options?.cache).toBe('no-store')
    expect(options?.headers).toMatchObject({
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache'
    })
  })
})
