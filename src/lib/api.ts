import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import { createApi, type BaseQueryFn } from '@reduxjs/toolkit/query/react'

export interface Innings { team: string; runs: number; wickets: number; overs: string; runRate: number }
export interface Match { id: string; series: string; format: string; status: string; live: boolean; venue: string; toss?: string; teams: [string, string]; innings: Innings[] }
export interface Fixture { id: string; series: string; teams: [string, string]; scores?: [string, string]; status?: string; matchType?: string; startTime: string; venue: string; state?: string }
export interface Result { id: string; series: string; date: string; venue: string; teams: [string, string]; scores: [string, string]; winner: string; margin: string; playerOfTheMatch?: string }
export interface BatterScore { name: string; dismissal: string; notOut?: boolean; runs: number; balls: number; fours: number; sixes: number; strikeRate: number }
export interface BowlerScore { name: string; overs: string; maidens: number; runs: number; wickets: number; noBalls: number; wides: number; economy: number }
export interface Partnership { players: string[]; runs: number; balls?: number }
export interface ScorecardInnings { inning: string; batting: BatterScore[]; didNotBat?: string[]; bowling: BowlerScore[]; extras: number; total: number; fallOfWickets?: string[]; partnerships?: Partnership[] }
export interface Scorecard { innings: ScorecardInnings[] }

interface CachedResponse {
  source: string | null
  updatedAt: number
  stale: boolean
}

export interface LiveScoresResponse extends CachedResponse { matches: Match[] }
export interface FixturesResponse extends CachedResponse { fixtures: Fixture[] }
export interface ResultsResponse extends CachedResponse { results: Result[] }
export interface MatchResponse extends CachedResponse { match: Match | null; loading: boolean }
export interface ScorecardResponse extends CachedResponse { scorecard: Scorecard | null; loading: boolean }

interface ApiError {
  status: number | 'NETWORK_ERROR'
  data: unknown
}

const httpClient = axios.create({
  baseURL: import.meta.env.DEV ? '' : 'http://localhost:4000',
  timeout: 15_000,
  headers: { Accept: 'application/json' }
})

const axiosBaseQuery: BaseQueryFn<
  AxiosRequestConfig,
  unknown,
  ApiError
> = async request => {
  try {
    const response = await httpClient(request)
    return { data: response.data }
  } catch (error) {
    if (error instanceof AxiosError) {
      const data = error.response?.data ?? (
        error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'
          ? 'The Cricket API request timed out. Check your connection and try again.'
          : 'Cannot reach the Cricket API server. Keep npm run dev running, then retry.'
      )
      return {
        error: {
          status: error.response?.status ?? 'NETWORK_ERROR',
          data
        }
      }
    }
    return { error: { status: 'NETWORK_ERROR', data: String(error) } }
  }
}

export const getApiErrorMessage = (error: unknown): string => {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = error.data
    if (typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string') {
      return data.error
    }
    if (typeof data === 'string') return data
  }
  return 'Could not connect to the cricket API. Check that the server is running and try again.'
}

export const cricketApi = createApi({
  reducerPath: 'cricketApi',
  baseQuery: axiosBaseQuery,
  keepUnusedDataFor: 60 * 60,
  tagTypes: ['LiveScores', 'Fixtures', 'Results', 'Match', 'Scorecard'],
  endpoints: builder => ({
    getLiveScores: builder.query<LiveScoresResponse, void>({
      query: () => ({ url: '/api/live' }),
      providesTags: ['LiveScores']
    }),
    getFixtures: builder.query<FixturesResponse, void>({
      query: () => ({ url: '/api/fixtures' }),
      providesTags: ['Fixtures']
    }),
    getResults: builder.query<ResultsResponse, void>({
      query: () => ({ url: '/api/results' }),
      providesTags: ['Results']
    }),
    getMatch: builder.query<MatchResponse, string>({
      query: id => ({ url: `/api/match/${encodeURIComponent(id)}` }),
      providesTags: (_result, _error, id) => [{ type: 'Match', id }]
    }),
    getScorecard: builder.query<ScorecardResponse, string>({
      query: id => ({ url: `/api/match/${encodeURIComponent(id)}/scorecard` }),
      providesTags: (_result, _error, id) => [{ type: 'Scorecard', id }]
    })
  })
})

export const {
  useGetLiveScoresQuery,
  useGetFixturesQuery,
  useGetResultsQuery,
  useGetMatchQuery,
  useGetScorecardQuery
} = cricketApi
