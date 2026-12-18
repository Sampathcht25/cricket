import assert from 'node:assert/strict'
import test from 'node:test'
import { flagForTeam } from '../components/CountryFlag'

test('resolves flags for full country names and provider team codes', () => {
  assert.equal(flagForTeam('New Zealand'), '🇳🇿')
  assert.equal(flagForTeam('India [IND]'), '🇮🇳')
  assert.equal(flagForTeam('South Africa [RSA]'), '🇿🇦')
  assert.equal(flagForTeam('Pakistan [PKA]'), '🇵🇰')
})
