import assert from 'node:assert/strict'
import test from 'node:test'
import { inningsForTeam } from './teamIdentity'

test('matches abbreviated innings to the corresponding full match team name', () => {
  const innings = [
    { team: 'NZ', runs: 251, wickets: 6, overs: '88', runRate: 2.85 },
    { team: 'IND', runs: 0, wickets: 0, overs: '0', runRate: 0 }
  ]

  assert.deepEqual(inningsForTeam(innings, 'New Zealand'), [innings[0]])
  assert.deepEqual(inningsForTeam(innings, 'India'), [innings[1]])
})

test('does not assign a score to the other team or show missing teams as available', () => {
  const innings = [
    { team: 'NZ 1st Innings', runs: 251, wickets: 6, overs: '88', runRate: 2.85 }
  ]

  assert.deepEqual(inningsForTeam(innings, 'New Zealand'), [innings[0]])
  assert.deepEqual(inningsForTeam(innings, 'India'), [])
})
