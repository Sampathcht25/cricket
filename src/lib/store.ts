import { configureStore } from '@reduxjs/toolkit'
import appReducer from './appSlice'
import { cricketApi } from './api'

export const store = configureStore({
  reducer: {
    app: appReducer,
    [cricketApi.reducerPath]: cricketApi.reducer
  },
  middleware: getDefaultMiddleware => getDefaultMiddleware().concat(cricketApi.middleware)
})

let lastSavedFavorites = store.getState().app.favoriteTeams
store.subscribe(() => {
  const favoriteTeams = store.getState().app.favoriteTeams
  if (favoriteTeams === lastSavedFavorites) return
  lastSavedFavorites = favoriteTeams

  try {
    if (typeof window === 'undefined') return
    window.localStorage.setItem('cricket-store', JSON.stringify({ state: { favTeams: favoriteTeams }, version: 0 }))
  } catch (error) {
    console.error('Could not persist favorite teams to local storage.', error)
  }
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
