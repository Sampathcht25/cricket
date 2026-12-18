import { lazy, Suspense } from 'react'
import { setView, type View } from '@/lib/appSlice'
import { useAppDispatch, useAppSelector } from '@/lib/hooks'
const LiveScores = lazy(() => import('@/features/scores/LiveScores'))
const Fixtures = lazy(() => import('@/features/fixtures/Fixtures'))
const Results = lazy(() => import('@/features/results/Results'))
const MatchCenter = lazy(() => import('@/features/match/MatchCenter'))
const nav: [View, string][] = [['live', 'Live'], ['fixtures', 'Fixtures'], ['results', 'Results'], ['rankings', 'Rankings'], ['favorites', 'Favorites']]
export default function App() {
  const dispatch = useAppDispatch()
  const { view, selectedMatchId } = useAppSelector(state => state.app)
  return (
    <div className="flex h-screen">
      <aside className="drag w-56 shrink-0 bg-neutral-200/60 px-3 pt-14 backdrop-blur dark:bg-neutral-900/60">
        <div className="mb-6 flex items-center gap-3 px-2">
          <img src="/icons/app_logo.png" alt="Cricket" className="h-10 w-10 rounded-xl object-cover" />
          <span className="text-sm font-bold tracking-wide text-neutral-900 dark:text-white">CRICKET</span>
        </div>
        <nav className="no-drag space-y-1">
          {nav.map(([v, label]) => (
            <button key={v} onClick={() => dispatch(setView(v))} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${view === v ? 'bg-accent text-white' : 'text-neutral-700 hover:bg-black/5 dark:text-neutral-200 dark:hover:bg-white/10'}`}>{label}</button>
          ))}
        </nav>
      </aside>
      <main className="flex-1 overflow-y-auto p-6 pt-12">
        <Suspense fallback={null}>
          {selectedMatchId ? <MatchCenter id={selectedMatchId} /> : view === 'live' ? <LiveScores /> : view === 'fixtures' ? <Fixtures /> : view === 'results' ? <Results /> : <p className="text-neutral-500">“{view}” — coming soon.</p>}
        </Suspense>
      </main>
    </div>
  )
}
