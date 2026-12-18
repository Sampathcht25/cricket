import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export interface CachedValue<T> {
  data: T
  source: string
  updatedAt: number
  stale: boolean
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export class PersistentCache {
  private readonly values = new Map<string, CachedValue<unknown>>()
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(private readonly filePath: string) {}

  async load(): Promise<void> {
    let contents: string
    try {
      contents = await readFile(this.filePath, 'utf8')
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') return
      throw error
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(contents)
    } catch (error) {
      throw new Error(`Could not parse persistent cricket cache at ${this.filePath}: ${String(error)}`)
    }
    if (!isRecord(parsed)) throw new Error(`Persistent cricket cache at ${this.filePath} has an invalid shape.`)
    for (const [key, value] of Object.entries(parsed)) {
      if (!isRecord(value) || typeof value.updatedAt !== 'number' || typeof value.source !== 'string' || !('data' in value)) {
        throw new Error(`Persistent cricket cache entry "${key}" is invalid.`)
      }
      this.values.set(key, {
        data: value.data,
        source: value.source,
        updatedAt: value.updatedAt,
        stale: value.stale === true
      })
    }
  }

  get<T>(key: string): CachedValue<T> | null {
    return (this.values.get(key) as CachedValue<T> | undefined) ?? null
  }

  async set<T>(key: string, value: CachedValue<T>): Promise<void> {
    this.values.set(key, value)
    await this.persist()
  }

  async markStale(key: string): Promise<void> {
    const value = this.values.get(key)
    if (!value || value.stale) return
    this.values.set(key, { ...value, stale: true })
    await this.persist()
  }

  private persist(): Promise<void> {
    this.writeQueue = this.writeQueue.catch(() => undefined).then(async () => {
      await mkdir(dirname(this.filePath), { recursive: true })
      const temporaryPath = `${this.filePath}.tmp`
      await writeFile(temporaryPath, JSON.stringify(Object.fromEntries(this.values)), 'utf8')
      await rename(temporaryPath, this.filePath)
    })
    return this.writeQueue
  }
}
