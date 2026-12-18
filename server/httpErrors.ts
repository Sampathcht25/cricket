export const providerErrorResponse = (
  error: unknown,
  fallback: string
): { status: 429 | 502 | 503; error: string } => {
  const message = error instanceof Error ? error.message : fallback

  if (/hits\s+today\s+exceeded\s+hits\s+limit/i.test(message)) {
    return {
      status: 429,
      error: 'Cricket Data daily API request limit reached. Wait for the provider quota to reset or use an API key with available quota.'
    }
  }
  if (/CRICAPI_KEY/.test(message)) {
    return { status: 503, error: message }
  }
  return { status: 502, error: message }
}
