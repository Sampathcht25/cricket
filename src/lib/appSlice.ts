import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export type View = 'live' | 'fixtures' | 'results' | 'rankings' | 'favorites'

interface AppState {
  view: View
  selectedMatchId: string | null
  favoriteTeams: string[]
}

const loadFavoriteTeams = (): string[] => {
  try {
    if (typeof window === 'undefined') return []
    const saved = window.localStorage.getItem('cricket-store')
    if (!saved) return []

    const state: unknown = JSON.parse(saved)
    if (typeof state !== 'object' || state === null || !('state' in state)) return []

    const savedState = state.state
    if (typeof savedState !== 'object' || savedState === null || !('favTeams' in savedState)) return []
    const favorites = savedState.favTeams
    return Array.isArray(favorites) && favorites.every(team => typeof team === 'string') ? favorites : []
  } catch (error) {
    console.error('Could not restore favorite teams from local storage.', error)
    return []
  }
}

const initialState: AppState = {
  view: 'live',
  selectedMatchId: null,
  favoriteTeams: loadFavoriteTeams()
}

const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setView(state, action: PayloadAction<View>) {
      state.view = action.payload
      state.selectedMatchId = null
    },
    selectMatch(state, action: PayloadAction<string | null>) {
      state.selectedMatchId = action.payload
    },
    toggleFavoriteTeam(state, action: PayloadAction<string>) {
      const team = action.payload
      state.favoriteTeams = state.favoriteTeams.includes(team)
        ? state.favoriteTeams.filter(favorite => favorite !== team)
        : [...state.favoriteTeams, team]
    }
  }
})

export const { setView, selectMatch, toggleFavoriteTeam } = appSlice.actions
export default appSlice.reducer
