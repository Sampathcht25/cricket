import assert from 'node:assert/strict'
import { test } from 'node:test'
import appReducer, { selectMatch, setView, toggleFavoriteTeam } from './appSlice'

test('Redux app state selects matches and resets selection when navigating', () => {
  const selected = appReducer(undefined, selectMatch('match-1'))
  assert.equal(selected.selectedMatchId, 'match-1')

  const navigated = appReducer(selected, setView('results'))
  assert.equal(navigated.view, 'results')
  assert.equal(navigated.selectedMatchId, null)
})

test('Redux app state toggles favorite teams', () => {
  const initial = appReducer(undefined, { type: 'init' })
  const favorited = appReducer(initial, toggleFavoriteTeam('India'))
  assert.deepEqual(favorited.favoriteTeams, [...initial.favoriteTeams, 'India'])

  const unfavorited = appReducer(favorited, toggleFavoriteTeam('India'))
  assert.deepEqual(unfavorited.favoriteTeams, initial.favoriteTeams)
})
