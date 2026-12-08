import { describe, expect, it } from 'vitest'
import {
  BLOCK_LABELS,
  REST_PRESETS_SEC,
  activateTimerBlock,
  cancelRestCountdown,
  computeTimerSnapshot,
  createInitialTimerState,
  extractPersistedTiming,
  formatClockSec,
  pauseTimer,
  resetTimer,
  startOrResumeTimer,
  startRestCountdown,
} from './session-timer'

describe('session-timer', () => {
  it('exposes expected rest presets and Spanish block labels', () => {
    expect(REST_PRESETS_SEC).toEqual([60, 90, 120, 180])
    expect(BLOCK_LABELS).toEqual({
      warmup: 'Calentamiento',
      main: 'Principales',
      fsl: 'FSL',
      assistance: 'Asistencia',
      cooldown: 'Vuelta a la calma',
    })
  })

  it('creates an idle initial state with sanitized default rest', () => {
    const state = createInitialTimerState()
    expect(state).toEqual({
      startedAtMs: null,
      accumulatedTotalSec: 0,
      activeBlock: null,
      blockStartedAtMs: null,
      blockDurationsSec: {},
      restTargetSec: 90,
      restEndsAtMs: null,
      isRunning: false,
    })

    expect(createInitialTimerState(120).restTargetSec).toBe(120)
    expect(createInitialTimerState(0).restTargetSec).toBe(90)
    expect(createInitialTimerState(-30).restTargetSec).toBe(90)
    expect(createInitialTimerState(Number.NaN).restTargetSec).toBe(90)
  })

  it('starts, pauses, and resumes without losing accumulated time', () => {
    const t0 = 1_000_000
    let state = createInitialTimerState()

    state = startOrResumeTimer(state, t0)
    expect(state.isRunning).toBe(true)
    expect(state.startedAtMs).toBe(t0)

    // Idempotent when already running
    expect(startOrResumeTimer(state, t0 + 5_000)).toBe(state)

    // Live snapshot while running
    const mid = computeTimerSnapshot(state, t0 + 45_000)
    expect(mid.totalElapsedSec).toBe(45)
    expect(mid.isRunning).toBe(true)

    // Pause consolidates elapsed seconds
    state = pauseTimer(state, t0 + 60_000)
    expect(state.isRunning).toBe(false)
    expect(state.startedAtMs).toBeNull()
    expect(state.accumulatedTotalSec).toBe(60)

    // Idempotent when already paused
    expect(pauseTimer(state, t0 + 90_000)).toBe(state)

    // Time while paused does not count
    expect(computeTimerSnapshot(state, t0 + 120_000).totalElapsedSec).toBe(60)

    // Resume and add 30s more
    state = startOrResumeTimer(state, t0 + 120_000)
    const afterResume = computeTimerSnapshot(state, t0 + 150_000)
    expect(afterResume.totalElapsedSec).toBe(90)
    expect(afterResume.isRunning).toBe(true)
  })

  it('auto-starts on first block activation and tracks block transitions', () => {
    const t0 = 2_000_000
    let state = createInitialTimerState()

    // Auto-starts from idle
    state = activateTimerBlock(state, 'warmup', t0)
    expect(state.isRunning).toBe(true)
    expect(state.activeBlock).toBe('warmup')
    expect(state.startedAtMs).toBe(t0)
    expect(state.blockStartedAtMs).toBe(t0)

    // Re-activating same block while running is a no-op
    expect(activateTimerBlock(state, 'warmup', t0 + 10_000)).toBe(state)

    // Switch to main after 180s
    state = activateTimerBlock(state, 'main', t0 + 180_000)
    expect(state.activeBlock).toBe('main')
    expect(state.blockDurationsSec).toEqual({ warmup: 180 })

    // Switch to fsl after 300s of main
    state = activateTimerBlock(state, 'fsl', t0 + 480_000)
    expect(state.activeBlock).toBe('fsl')
    expect(state.blockDurationsSec).toEqual({ warmup: 180, main: 300 })

    // Return to main after 120s of fsl and run for 60s more
    state = activateTimerBlock(state, 'main', t0 + 600_000)
    const snap = computeTimerSnapshot(state, t0 + 660_000)
    expect(snap.totalElapsedSec).toBe(660)
    expect(snap.activeBlock).toBe('main')
    expect(snap.blockDurationsSec).toEqual({
      warmup: 180,
      main: 360,
      fsl: 120,
    })
  })

  it('preserves active block across pause/resume and resumes on new block activation', () => {
    const t0 = 3_000_000
    let state = activateTimerBlock(createInitialTimerState(), 'assistance', t0)

    state = pauseTimer(state, t0 + 90_000)
    expect(state.activeBlock).toBe('assistance')
    expect(state.blockDurationsSec).toEqual({ assistance: 90 })
    expect(state.blockStartedAtMs).toBeNull()

    // Resuming continues the same active block
    state = startOrResumeTimer(state, t0 + 150_000)
    expect(state.blockStartedAtMs).toBe(t0 + 150_000)
    expect(computeTimerSnapshot(state, t0 + 180_000).blockDurationsSec).toEqual({
      assistance: 120,
    })

    // Pausing then activating another block resumes and switches cleanly
    state = pauseTimer(state, t0 + 180_000)
    state = activateTimerBlock(state, 'cooldown', t0 + 200_000)
    expect(state.isRunning).toBe(true)
    expect(state.activeBlock).toBe('cooldown')
    expect(computeTimerSnapshot(state, t0 + 245_000)).toMatchObject({
      totalElapsedSec: 165,
      activeBlock: 'cooldown',
      blockDurationsSec: {
        assistance: 120,
        cooldown: 45,
      },
    })
  })

  it('resets state completely', () => {
    const t0 = 4_000_000
    let state = activateTimerBlock(createInitialTimerState(90), 'main', t0)
    state = startRestCountdown(state, 120, t0 + 10_000)
    state = pauseTimer(state, t0 + 60_000)

    const cleared = resetTimer(180)
    expect(cleared).toEqual(createInitialTimerState(180))
    expect(computeTimerSnapshot(cleared, t0 + 70_000)).toEqual({
      totalElapsedSec: 0,
      activeBlock: null,
      blockDurationsSec: {},
      restRemainingSec: 0,
      isRunning: false,
      isRestActive: false,
      isRestFinished: false,
    })
  })

  it('handles rest countdown lifecycle, ceiling rounding, completion, and cancellation', () => {
    const t0 = 5_000_000
    let state = createInitialTimerState(90)

    // Idle rest state
    expect(computeTimerSnapshot(state, t0)).toMatchObject({
      restRemainingSec: 0,
      isRestActive: false,
      isRestFinished: false,
    })

    // Start 60s rest
    state = startRestCountdown(state, 60, t0)
    expect(state.restTargetSec).toBe(60)
    expect(state.restEndsAtMs).toBe(t0 + 60_000)

    expect(computeTimerSnapshot(state, t0)).toMatchObject({
      restRemainingSec: 60,
      isRestActive: true,
      isRestFinished: false,
    })

    // 500ms remaining still shows 1s and active
    expect(computeTimerSnapshot(state, t0 + 59_500)).toMatchObject({
      restRemainingSec: 1,
      isRestActive: true,
      isRestFinished: false,
    })

    // Exact end -> finished
    expect(computeTimerSnapshot(state, t0 + 60_000)).toMatchObject({
      restRemainingSec: 0,
      isRestActive: false,
      isRestFinished: true,
    })

    // Past end -> remains finished
    expect(computeTimerSnapshot(state, t0 + 75_000)).toMatchObject({
      restRemainingSec: 0,
      isRestActive: false,
      isRestFinished: true,
    })

    // Cancel clears countdown
    state = cancelRestCountdown(state)
    expect(state.restEndsAtMs).toBeNull()
    expect(cancelRestCountdown(state)).toBe(state)
    expect(computeTimerSnapshot(state, t0 + 75_000)).toMatchObject({
      restRemainingSec: 0,
      isRestActive: false,
      isRestFinished: false,
    })
  })

  it('extracts persisted timing only when elapsed time is positive and omits zero-second blocks', () => {
    const t0 = 6_000_000
    const idle = createInitialTimerState()
    expect(extractPersistedTiming(idle, t0)).toEqual({})

    // Manual start without blocks
    const manual = startOrResumeTimer(idle, t0)
    expect(extractPersistedTiming(manual, t0 + 500)).toEqual({})
    expect(extractPersistedTiming(manual, t0 + 45_000)).toEqual({
      durationSec: 45,
    })

    // With blocks: warmup 0s (switched immediately), main 120s, fsl 60s (still running)
    let blocked = activateTimerBlock(idle, 'warmup', t0)
    blocked = activateTimerBlock(blocked, 'main', t0 + 500)
    blocked = activateTimerBlock(blocked, 'fsl', t0 + 120_500)

    expect(extractPersistedTiming(blocked, t0 + 180_500)).toEqual({
      durationSec: 180,
      blockDurationsSec: {
        main: 120,
        fsl: 60,
      },
    })
  })

  it('guards against negative clock deltas', () => {
    const t0 = 10_000
    const state = activateTimerBlock(createInitialTimerState(), 'main', t0)
    const snap = computeTimerSnapshot(state, t0 - 5_000)
    expect(snap.totalElapsedSec).toBe(0)
    expect(snap.blockDurationsSec).toEqual({})
  })

  it('formats seconds as MM:SS or H:MM:SS', () => {
    expect(formatClockSec(0)).toBe('00:00')
    expect(formatClockSec(5)).toBe('00:05')
    expect(formatClockSec(59)).toBe('00:59')
    expect(formatClockSec(60)).toBe('01:00')
    expect(formatClockSec(65)).toBe('01:05')
    expect(formatClockSec(3599)).toBe('59:59')
    expect(formatClockSec(3600)).toBe('1:00:00')
    expect(formatClockSec(3661)).toBe('1:01:01')
    expect(formatClockSec(36_725)).toBe('10:12:05')
    expect(formatClockSec(-15)).toBe('00:00')
    expect(formatClockSec(Number.NaN)).toBe('00:00')
    expect(formatClockSec(61.9)).toBe('01:01')
  })
})
