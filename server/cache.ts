export type Cache = Map<string, { at: number; data: unknown }>

export async function cached<T>(
  cache: Cache,
  key: string,
  ttl: number,
  fn: () => Promise<T>,
  forceRefresh = false
): Promise<{ data: T; updatedAt: number }> {
  const hit = cache.get(key)
  if (!forceRefresh && hit && Date.now() - hit.at < ttl) return { data: hit.data as T, updatedAt: hit.at }

  try {
    const data = await fn()
    const at = Date.now()
    cache.set(key, { at, data })
    return { data, updatedAt: at }
  } catch (error) {
    if (hit) return { data: hit.data as T, updatedAt: hit.at }
    throw error
  }
}
