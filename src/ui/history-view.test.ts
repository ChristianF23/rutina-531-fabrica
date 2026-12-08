import { describe, expect, it } from 'vitest'
import type { WorkoutSession } from '../domain/types'
import {
  HISTORY_CHART_VIEWBOX,
  buildHistoryChartModel,
  filterAndSortSessions,
  formatDurationLabel,
  formatFilterSummary,
} from './history-view'

function makeSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: 'session-1',
    date: '2026-04-01',
    lift: 'Deadlift',
    cycle: 1,
    week: 1,
    rm_kg: 120,
    tm_kg: 107.5,
    warmupSets: [],
    mainSets: [
      {
        setId: 'main-1',
        category: 'main',
        setNumber: 1,
        percentage: 0.65,
        weightKg: 70,
        targetReps: 5,
        completedReps: 5,
        completed: true,
        isAmrap: false,
      },
      {
        setId: 'main-2',
        category: 'main',
        setNumber: 2,
        percentage: 0.75,
        weightKg: 80,
        targetReps: 5,
        completedReps: 5,
        completed: true,
        isAmrap: false,
      },
      {
        setId: 'main-3',
        category: 'main',
        setNumber: 3,
        percentage: 0.85,
        weightKg: 92.5,
        targetReps: 5,
        completedReps: 8,
        completed: true,
        isAmrap: true,
      },
    ],
    fslSets: [],
    topSetReps: 8,
    estimated1RmKg: 117.2,
    assistance: [],
    cooldownDone: true,
    xpEarned: 120,
    createdAt: '2026-04-01T18:00:00.000Z',
    ...overrides,
  }
}

describe('filterAndSortSessions', () => {
  it('ordena de más reciente a más antigua por defecto usando date y createdAt', () => {
    const input = [
      makeSession({
        id: 's1',
        date: '2026-04-01',
        createdAt: '2026-04-01T10:00:00.000Z',
      }),
      makeSession({
        id: 's2',
        date: '2026-04-03',
        createdAt: '2026-04-03T09:00:00.000Z',
      }),
      makeSession({
        id: 's3',
        date: '2026-04-01',
        createdAt: '2026-04-01T19:00:00.000Z',
      }),
    ]

    const result = filterAndSortSessions(input, 'all')
    expect(result.map((s) => s.id)).toEqual(['s2', 's3', 's1'])
    expect(input.map((s) => s.id)).toEqual(['s1', 's2', 's3'])
  })

  it('filtra por levantamiento y permite orden ascendente', () => {
    const input = [
      makeSession({ id: 'd2', lift: 'Deadlift', date: '2026-04-05' }),
      makeSession({ id: 'b1', lift: 'Press banca', date: '2026-04-02' }),
      makeSession({ id: 'd1', lift: 'Deadlift', date: '2026-04-01' }),
    ]

    const asc = filterAndSortSessions(input, 'Deadlift', 'asc')
    expect(asc.map((s) => s.id)).toEqual(['d1', 'd2'])
  })
})

describe('formatDurationLabel', () => {
  it('maneja duraciones ausentes, cero o inválidas', () => {
    expect(formatDurationLabel(undefined)).toBe('—')
    expect(formatDurationLabel(0)).toBe('—')
    expect(formatDurationLabel(-30)).toBe('—')
    expect(formatDurationLabel(Number.NaN)).toBe('—')
  })

  it('formatea segundos, minutos exactos y minutos con segundos', () => {
    expect(formatDurationLabel(45)).toBe('45s')
    expect(formatDurationLabel(2520)).toBe('42 min')
    expect(formatDurationLabel(2535)).toBe('42m 15s')
  })
})

describe('formatFilterSummary', () => {
  it('devuelve resumen legible para singular y plural', () => {
    expect(formatFilterSummary('all', 0)).toBe('0 sesiones registradas')
    expect(formatFilterSummary('all', 1)).toBe('1 sesión registrada')
    expect(formatFilterSummary('Deadlift', 1)).toBe('1 sesión de Deadlift')
    expect(formatFilterSummary('Press banca', 3)).toBe('3 sesiones de Press banca')
  })
})

describe('buildHistoryChartModel', () => {
  it('retorna modelo vacío sin NaN cuando no hay sesiones', () => {
    const model = buildHistoryChartModel([], 'all', 'estimated1Rm')
    expect(model.points).toEqual([])
    expect(model.polylinePoints).toBe('')
    expect(model.minValue).toBeNull()
    expect(model.maxValue).toBeNull()
    expect(model.latestValue).toBeNull()
    expect(model.unit).toBe('kg')
  })

  it('centra un único punto dentro del viewBox sin NaN', () => {
    const model = buildHistoryChartModel(
      [makeSession({ id: 'only', estimated1RmKg: 125 })],
      'Deadlift',
      'estimated1Rm',
    )

    expect(model.points).toHaveLength(1)
    expect(model.points[0].x).toBe(HISTORY_CHART_VIEWBOX.width / 2)
    expect(model.points[0].y).toBe(HISTORY_CHART_VIEWBOX.height / 2)
    expect(model.minValue).toBe(125)
    expect(model.maxValue).toBe(125)
    expect(model.latestValue).toBe(125)
    expect(model.polylinePoints).toBe('160,75')
  })

  it('proyecta múltiples sesiones en orden ascendente respetando padding y extremos', () => {
    const sessions = [
      makeSession({ id: 's3', date: '2026-04-15', estimated1RmKg: 130 }),
      makeSession({ id: 's1', date: '2026-04-01', estimated1RmKg: 110 }),
      makeSession({ id: 's2', date: '2026-04-08', estimated1RmKg: 120 }),
    ]

    const model = buildHistoryChartModel(sessions, 'all', 'estimated1Rm')
    expect(model.points.map((p) => p.sessionId)).toEqual(['s1', 's2', 's3'])
    expect(model.minValue).toBe(110)
    expect(model.maxValue).toBe(130)
    expect(model.latestValue).toBe(130)

    const { width, height, paddingX, paddingY } = HISTORY_CHART_VIEWBOX
    expect(model.points[0].x).toBe(paddingX)
    expect(model.points[0].y).toBe(height - paddingY)
    expect(model.points[1].x).toBe(width / 2)
    expect(model.points[1].y).toBe(height / 2)
    expect(model.points[2].x).toBe(width - paddingX)
    expect(model.points[2].y).toBe(paddingY)
    expect(model.polylinePoints).toBe('20,134 160,75 300,16')
  })

  it('evita división por cero cuando todos los valores son iguales', () => {
    const sessions = [
      makeSession({ id: 's1', date: '2026-04-01', estimated1RmKg: 100 }),
      makeSession({ id: 's2', date: '2026-04-08', estimated1RmKg: 100 }),
      makeSession({ id: 's3', date: '2026-04-15', estimated1RmKg: 100 }),
    ]

    const model = buildHistoryChartModel(sessions, 'Deadlift', 'estimated1Rm')
    expect(model.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true)
    expect(model.points.every((p) => p.y === HISTORY_CHART_VIEWBOX.height / 2)).toBe(true)
  })

  it('filtra semana 4 (deload) y reps <= 0 para la métrica amrapReps', () => {
    const sessions = [
      makeSession({ id: 'w1', date: '2026-04-01', week: 1, topSetReps: 9 }),
      makeSession({ id: 'w4', date: '2026-04-22', week: 4, topSetReps: 5 }),
      makeSession({ id: 'w2', date: '2026-04-08', week: 2, topSetReps: 0 }),
      makeSession({ id: 'w3', date: '2026-04-15', week: 3, topSetReps: 6 }),
    ]

    const model = buildHistoryChartModel(sessions, 'all', 'amrapReps')
    expect(model.unit).toBe('reps')
    expect(model.points.map((p) => p.sessionId)).toEqual(['w1', 'w3'])
    expect(model.minValue).toBe(6)
    expect(model.maxValue).toBe(9)
    expect(model.latestValue).toBe(6)
  })

  it('omite sesiones V1 sin durationSec y convierte duración a minutos con 1 decimal', () => {
    const sessions = [
      makeSession({ id: 'v1', date: '2026-04-01', durationSec: undefined }),
      makeSession({ id: 'zero', date: '2026-04-02', durationSec: 0 }),
      makeSession({ id: 'v2a', date: '2026-04-08', durationSec: 2730 }),
      makeSession({ id: 'v2b', date: '2026-04-15', durationSec: 3600 }),
    ]

    const model = buildHistoryChartModel(sessions, 'all', 'durationMin')
    expect(model.unit).toBe('min')
    expect(model.points.map((p) => p.sessionId)).toEqual(['v2a', 'v2b'])
    expect(model.points.map((p) => p.value)).toEqual([45.5, 60])
    expect(model.minValue).toBe(45.5)
    expect(model.maxValue).toBe(60)
    expect(model.latestValue).toBe(60)
  })

  it('omite sesiones con estimated1RmKg <= 0', () => {
    const sessions = [
      makeSession({ id: 'zero', date: '2026-04-01', estimated1RmKg: 0 }),
      makeSession({ id: 'ok', date: '2026-04-08', estimated1RmKg: 115.4 }),
    ]

    const model = buildHistoryChartModel(sessions, 'all', 'estimated1Rm')
    expect(model.points.map((p) => p.sessionId)).toEqual(['ok'])
    expect(model.latestValue).toBe(115.4)
  })
})
