import {
  SESSION_BLOCK_KEYS,
  type BlockDurationsSec,
  type SessionBlockKey,
} from '../domain/types'

export const REST_PRESETS_SEC = [60, 90, 120, 180] as const

export const BLOCK_LABELS: Record<SessionBlockKey, string> = {
  warmup: 'Calentamiento',
  main: 'Principales',
  fsl: 'FSL',
  assistance: 'Asistencia',
  cooldown: 'Vuelta a la calma',
}

export interface SessionTimerState {
  startedAtMs: number | null
  accumulatedTotalSec: number
  activeBlock: SessionBlockKey | null
  blockStartedAtMs: number | null
  blockDurationsSec: BlockDurationsSec
  restTargetSec: number
  restEndsAtMs: number | null
  isRunning: boolean
}

export interface SessionTimerSnapshot {
  totalElapsedSec: number
  activeBlock: SessionBlockKey | null
  blockDurationsSec: BlockDurationsSec
  restRemainingSec: number
  isRunning: boolean
  isRestActive: boolean
  isRestFinished: boolean
}

export interface PersistedSessionTiming {
  durationSec?: number
  blockDurationsSec?: BlockDurationsSec
}

const DEFAULT_REST_SEC = 90

function normalizeRestSec(durationSec: number | undefined, fallback: number): number {
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0) {
    return Math.round(durationSec)
  }
  return fallback
}

function computeElapsedSec(startedAtMs: number | null, nowMs: number): number {
  if (startedAtMs === null) return 0
  const diffMs = nowMs - startedAtMs
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0
  return Math.floor(diffMs / 1000)
}

function addBlockDuration(
  durations: BlockDurationsSec,
  block: SessionBlockKey,
  deltaSec: number,
): BlockDurationsSec {
  if (deltaSec <= 0) return durations
  const next: BlockDurationsSec = { ...durations }
  next[block] = (next[block] ?? 0) + deltaSec
  return next
}

export function createInitialTimerState(
  defaultRestSec: number = DEFAULT_REST_SEC,
): SessionTimerState {
  return {
    startedAtMs: null,
    accumulatedTotalSec: 0,
    activeBlock: null,
    blockStartedAtMs: null,
    blockDurationsSec: {},
    restTargetSec: normalizeRestSec(defaultRestSec, DEFAULT_REST_SEC),
    restEndsAtMs: null,
    isRunning: false,
  }
}

export function startOrResumeTimer(
  state: SessionTimerState,
  nowMs: number,
): SessionTimerState {
  if (state.isRunning) return state
  return {
    ...state,
    isRunning: true,
    startedAtMs: nowMs,
    blockStartedAtMs: state.activeBlock !== null ? nowMs : null,
  }
}

export function pauseTimer(
  state: SessionTimerState,
  nowMs: number,
): SessionTimerState {
  if (!state.isRunning) return state

  const totalDelta = computeElapsedSec(state.startedAtMs, nowMs)
  let nextBlockDurations = state.blockDurationsSec

  if (state.activeBlock !== null && state.blockStartedAtMs !== null) {
    const blockDelta = computeElapsedSec(state.blockStartedAtMs, nowMs)
    nextBlockDurations = addBlockDuration(
      state.blockDurationsSec,
      state.activeBlock,
      blockDelta,
    )
  }

  return {
    ...state,
    isRunning: false,
    startedAtMs: null,
    accumulatedTotalSec: state.accumulatedTotalSec + totalDelta,
    blockStartedAtMs: null,
    blockDurationsSec: nextBlockDurations,
  }
}

export function resetTimer(
  defaultRestSec: number = DEFAULT_REST_SEC,
): SessionTimerState {
  return createInitialTimerState(defaultRestSec)
}

export function activateTimerBlock(
  state: SessionTimerState,
  block: SessionBlockKey,
  nowMs: number,
): SessionTimerState {
  if (!state.isRunning) {
    return {
      ...state,
      isRunning: true,
      startedAtMs: nowMs,
      activeBlock: block,
      blockStartedAtMs: nowMs,
    }
  }

  if (state.activeBlock === block) {
    if (state.blockStartedAtMs !== null) return state
    return {
      ...state,
      blockStartedAtMs: nowMs,
    }
  }

  let nextBlockDurations = state.blockDurationsSec
  if (state.activeBlock !== null && state.blockStartedAtMs !== null) {
    const prevDelta = computeElapsedSec(state.blockStartedAtMs, nowMs)
    nextBlockDurations = addBlockDuration(
      state.blockDurationsSec,
      state.activeBlock,
      prevDelta,
    )
  }

  return {
    ...state,
    startedAtMs: state.startedAtMs ?? nowMs,
    activeBlock: block,
    blockStartedAtMs: nowMs,
    blockDurationsSec: nextBlockDurations,
  }
}

export function startRestCountdown(
  state: SessionTimerState,
  durationSec: number,
  nowMs: number,
): SessionTimerState {
  const safeDuration = normalizeRestSec(
    durationSec,
    normalizeRestSec(state.restTargetSec, DEFAULT_REST_SEC),
  )
  return {
    ...state,
    restTargetSec: safeDuration,
    restEndsAtMs: nowMs + safeDuration * 1000,
  }
}

export function cancelRestCountdown(state: SessionTimerState): SessionTimerState {
  if (state.restEndsAtMs === null) return state
  return {
    ...state,
    restEndsAtMs: null,
  }
}

export function computeTimerSnapshot(
  state: SessionTimerState,
  nowMs: number,
): SessionTimerSnapshot {
  const runningTotalDelta = state.isRunning
    ? computeElapsedSec(state.startedAtMs, nowMs)
    : 0
  const totalElapsedSec = state.accumulatedTotalSec + runningTotalDelta

  let blockDurationsSec: BlockDurationsSec = { ...state.blockDurationsSec }
  if (
    state.isRunning &&
    state.activeBlock !== null &&
    state.blockStartedAtMs !== null
  ) {
    const runningBlockDelta = computeElapsedSec(state.blockStartedAtMs, nowMs)
    blockDurationsSec = addBlockDuration(
      blockDurationsSec,
      state.activeBlock,
      runningBlockDelta,
    )
  }

  let restRemainingSec = 0
  let isRestActive = false
  let isRestFinished = false

  if (state.restEndsAtMs !== null) {
    const remainingMs = state.restEndsAtMs - nowMs
    if (remainingMs > 0) {
      restRemainingSec = Math.ceil(remainingMs / 1000)
      isRestActive = true
    } else {
      restRemainingSec = 0
      isRestFinished = true
    }
  }

  return {
    totalElapsedSec,
    activeBlock: state.activeBlock,
    blockDurationsSec,
    restRemainingSec,
    isRunning: state.isRunning,
    isRestActive,
    isRestFinished,
  }
}

export function extractPersistedTiming(
  state: SessionTimerState,
  nowMs: number,
): PersistedSessionTiming {
  const snapshot = computeTimerSnapshot(state, nowMs)
  if (snapshot.totalElapsedSec <= 0) {
    return {}
  }

  const filteredBlocks: BlockDurationsSec = {}
  let hasBlocks = false
  for (const key of SESSION_BLOCK_KEYS) {
    const value = snapshot.blockDurationsSec[key]
    if (typeof value === 'number' && value > 0) {
      filteredBlocks[key] = value
      hasBlocks = true
    }
  }

  if (hasBlocks) {
    return {
      durationSec: snapshot.totalElapsedSec,
      blockDurationsSec: filteredBlocks,
    }
  }

  return {
    durationSec: snapshot.totalElapsedSec,
  }
}

export function formatClockSec(totalSec: number): string {
  const safeSec =
    Number.isFinite(totalSec) && totalSec > 0 ? Math.floor(totalSec) : 0
  const hours = Math.floor(safeSec / 3600)
  const minutes = Math.floor((safeSec % 3600) / 60)
  const seconds = safeSec % 60
  const pad = (value: number) => String(value).padStart(2, '0')

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`
  }
  return `${pad(minutes)}:${pad(seconds)}`
}
