import type { LiftName, WorkoutSession } from '../domain/types'

export type HistoryLiftFilter = 'all' | LiftName

export type HistoryChartMetric = 'estimated1Rm' | 'amrapReps' | 'durationMin'

export type HistoryChartUnit = 'kg' | 'reps' | 'min'

export const HISTORY_CHART_VIEWBOX = {
  width: 320,
  height: 150,
  paddingX: 20,
  paddingY: 16,
} as const

export interface HistoryChartPoint {
  sessionId: string
  date: string
  lift: LiftName
  value: number
  label: string
  x: number
  y: number
}

export interface HistoryChartModel {
  metric: HistoryChartMetric
  title: string
  unit: HistoryChartUnit
  width: number
  height: number
  points: HistoryChartPoint[]
  polylinePoints: string
  minValue: number | null
  maxValue: number | null
  latestValue: number | null
}

const CHART_METRIC_META: Record<
  HistoryChartMetric,
  { title: string; unit: HistoryChartUnit }
> = {
  estimated1Rm: { title: '1RM estimado', unit: 'kg' },
  amrapReps: { title: 'Repeticiones AMRAP', unit: 'reps' },
  durationMin: { title: 'Duración de sesión', unit: 'min' },
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10
}

function compareStringsAsc(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

export function filterAndSortSessions(
  sessions: WorkoutSession[],
  filter: HistoryLiftFilter,
  order: 'asc' | 'desc' = 'desc',
): WorkoutSession[] {
  const filtered =
    filter === 'all'
      ? [...sessions]
      : sessions.filter((session) => session.lift === filter)

  const direction = order === 'asc' ? 1 : -1

  return filtered.sort((a, b) => {
    const byDate = compareStringsAsc(a.date, b.date)
    if (byDate !== 0) return byDate * direction
    const byCreatedAt = compareStringsAsc(a.createdAt, b.createdAt)
    if (byCreatedAt !== 0) return byCreatedAt * direction
    return compareStringsAsc(a.id, b.id) * direction
  })
}

export function formatDurationLabel(durationSec?: number): string {
  if (
    typeof durationSec !== 'number' ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    return '—'
  }

  const totalSeconds = Math.round(durationSec)
  if (totalSeconds <= 0) return '—'
  if (totalSeconds < 60) return `${totalSeconds}s`

  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (seconds === 0) return `${minutes} min`
  return `${minutes}m ${seconds}s`
}

export function formatFilterSummary(
  filter: HistoryLiftFilter,
  count: number,
): string {
  const safeCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
  const noun = safeCount === 1 ? 'sesión' : 'sesiones'
  if (filter === 'all') {
    const suffix = safeCount === 1 ? 'registrada' : 'registradas'
    return `${safeCount} ${noun} ${suffix}`
  }
  return `${safeCount} ${noun} de ${filter}`
}

function extractMetricValue(
  session: WorkoutSession,
  metric: HistoryChartMetric,
): number | null {
  if (metric === 'estimated1Rm') {
    if (
      !Number.isFinite(session.estimated1RmKg) ||
      session.estimated1RmKg <= 0
    ) {
      return null
    }
    return roundToOneDecimal(session.estimated1RmKg)
  }

  if (metric === 'amrapReps') {
    if (
      session.week < 1 ||
      session.week > 3 ||
      !Number.isFinite(session.topSetReps) ||
      session.topSetReps <= 0
    ) {
      return null
    }
    return Math.round(session.topSetReps)
  }

  if (
    typeof session.durationSec !== 'number' ||
    !Number.isFinite(session.durationSec) ||
    session.durationSec <= 0
  ) {
    return null
  }
  return roundToOneDecimal(session.durationSec / 60)
}

export function buildHistoryChartModel(
  sessions: WorkoutSession[],
  filter: HistoryLiftFilter,
  metric: HistoryChartMetric,
): HistoryChartModel {
  const { width, height, paddingX, paddingY } = HISTORY_CHART_VIEWBOX
  const meta = CHART_METRIC_META[metric]
  const ordered = filterAndSortSessions(sessions, filter, 'asc')

  const entries: Array<{ session: WorkoutSession; value: number }> = []
  for (const session of ordered) {
    const value = extractMetricValue(session, metric)
    if (value !== null) {
      entries.push({ session, value })
    }
  }

  if (entries.length === 0) {
    return {
      metric,
      title: meta.title,
      unit: meta.unit,
      width,
      height,
      points: [],
      polylinePoints: '',
      minValue: null,
      maxValue: null,
      latestValue: null,
    }
  }

  const values = entries.map((entry) => entry.value)
  const minValue = Math.min(...values)
  const maxValue = Math.max(...values)
  const latestValue = values[values.length - 1]
  const valueSpan = maxValue - minValue
  const plotWidth = width - paddingX * 2
  const plotHeight = height - paddingY * 2
  const count = entries.length

  const points: HistoryChartPoint[] = entries.map(({ session, value }, index) => {
    const x =
      count === 1
        ? roundToOneDecimal(width / 2)
        : roundToOneDecimal(paddingX + (index / (count - 1)) * plotWidth)

    const y =
      valueSpan === 0
        ? roundToOneDecimal(height / 2)
        : roundToOneDecimal(
            height - paddingY - ((value - minValue) / valueSpan) * plotHeight,
          )

    return {
      sessionId: session.id,
      date: session.date,
      lift: session.lift,
      value,
      label: `${session.date} · ${session.lift}: ${value} ${meta.unit}`,
      x,
      y,
    }
  })

  const polylinePoints = points.map((point) => `${point.x},${point.y}`).join(' ')

  return {
    metric,
    title: meta.title,
    unit: meta.unit,
    width,
    height,
    points,
    polylinePoints,
    minValue,
    maxValue,
    latestValue,
  }
}
