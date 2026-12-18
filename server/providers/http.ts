const USER_AGENT = 'CricketDesktop/0.1 (+https://github.com; server-side cricket data client)'
const MAX_ATTEMPTS = 3

const delay = (milliseconds: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, milliseconds))

const retryAfterMilliseconds = (value: string | null): number | null => {
  if (!value) return null
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now())
}

const backoffMilliseconds = (attempt: number): number =>
  Math.round(500 * 2 ** attempt * (0.75 + Math.random() * 0.5))

export const requestJson = async (url: string): Promise<unknown> => {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    let response: Response
    try {
      response = await fetch(url, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
          'User-Agent': USER_AGENT
        },
        signal: AbortSignal.timeout(10_000)
      })
    } catch (error) {
      if (attempt === MAX_ATTEMPTS - 1) {
        throw new Error(`Upstream request failed: ${error instanceof Error ? error.message : String(error)}`)
      }
      await delay(backoffMilliseconds(attempt))
      continue
    }

    if (response.ok) return response.json()

    const retryable = response.status === 429 || response.status >= 500
    if (!retryable || attempt === MAX_ATTEMPTS - 1) {
      throw new Error(`Upstream returned HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}.`)
    }
    await delay(retryAfterMilliseconds(response.headers.get('retry-after')) ?? backoffMilliseconds(attempt))
  }

  throw new Error('Upstream request failed after retries.')
}
