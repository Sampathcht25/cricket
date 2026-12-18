import { useEffect, useState } from 'react'

interface FreshnessIndicatorProps {
  updatedAt: number
  stale: boolean
}

const formatAge = (milliseconds: number): string => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  if (seconds < 60) return `Updated ${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `Updated ${minutes}m ago`
  return `Updated ${Math.floor(minutes / 60)}h ago`
}

export default function FreshnessIndicator({ updatedAt, stale }: FreshnessIndicatorProps) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <span className={stale ? 'text-amber-700 dark:text-amber-300' : 'text-neutral-500'}>
      {updatedAt > 0 ? formatAge(now - updatedAt) : 'Waiting for update'}
      {stale && ' · stale'}
    </span>
  )
}
