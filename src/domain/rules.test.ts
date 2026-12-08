import { describe, expect, it } from 'vitest'
import {
  buildSessionPrescription,
  calculateLevelFromXp,
  calculateSessionXp,
  computeAssistanceCompletionRatio,
  estimateEpley1Rm,
  evaluateBadges,
  roundToIncrement,
  shouldSuggestTmRecalibration,
  XP_PER_LEVEL,
} from './rules'
import type {
  AssistanceExerciseLog,
  CompletedSetEntry,
  PrescribedSet,
  WorkoutSession,
} from './types'

function toCompletedSets(
  sets: PrescribedSet[],
  completed = true,
  overrideAmrapReps?: number,
): CompletedSetEntry[] {
  return sets.map((set) => ({
    setId: set.id,
    category: set.category,
    setNumber: set.setNumber,
    percentage: set.percentage,
    weightKg: set.targetWeightKg,
    targetReps: set.targetReps,
    completedReps:
      set.isAmrap && overrideAmrapReps !== undefined
        ? overrideAmrapReps
        : completed
          ? set.targetReps
          : 0,
    completed,
    isAmrap: set.isAmrap,
  }))
}

function makeSampleSession(
  overrides: Partial<WorkoutSession> = {},
): WorkoutSession {
  const week = overrides.week ?? 3
  const tmKg = overrides.tm_kg ?? 18
  const prescription = buildSessionPrescription(tmKg, week, {
    incrementKg: 0.5,
  })
  const topSetReps = overrides.topSetReps ?? (week === 4 ? 5 : 3)

  return {
    id: overrides.id ?? 'session-1',
    date: overrides.date ?? '2026-12-08',
    lift: overrides.lift ?? 'Deadlift',
    cycle: overrides.cycle ?? 1,
    week,
    rm_kg: overrides.rm_kg ?? 20,
    tm_kg: tmKg,
    warmupSets: overrides.warmupSets ?? toCompletedSets(prescription.warmup),
    mainSets:
      overrides.mainSets ?? toCompletedSets(prescription.main, true, topSetReps),
    fslSets: overrides.fslSets ?? toCompletedSets(prescription.fsl),
    topSetReps,
    estimated1RmKg: overrides.estimated1RmKg ?? estimateEpley1Rm(17, topSetReps),
    assistance: overrides.assistance ?? [],
    cooldownDone: overrides.cooldownDone ?? true,
    notes: overrides.notes,
    xpEarned: overrides.xpEarned ?? 0,
    createdAt: overrides.createdAt ?? '2026-12-08T10:00:00.000Z',
  }
}

describe('roundToIncrement', () => {
  it('rounds values to the nearest default 2.5 kg increment', () => {
    expect(roundToIncrement(61.2)).toBe(60)
    expect(roundToIncrement(61.3)).toBe(62.5)
    expect(roundToIncrement(100)).toBe(100)
  })

  it('supports micro-increments without floating point drift', () => {
    expect(roundToIncrement(18 * 0.95, 0.5)).toBe(17)
    expect(roundToIncrement(18 * 0.85, 0.5)).toBe(15.5)
    expect(roundToIncrement(3.74, 1.25)).toBe(3.75)
  })

  it('handles non-positive increments and non-finite inputs safely', () => {
    expect(roundToIncrement(42.3, 0)).toBe(42.3)
    expect(roundToIncrement(-0, 2.5)).toBe(0)
    expect(roundToIncrement(Number.NaN, 2.5)).toBe(0)
  })
})

describe('estimateEpley1Rm', () => {
  it('returns 0 when weight or reps are non-positive', () => {
    expect(estimateEpley1Rm(0, 5)).toBe(0)
    expect(estimateEpley1Rm(60, 0)).toBe(0)
    expect(estimateEpley1Rm(-20, 5)).toBe(0)
  })

  it('returns exact weight for a 1-rep set', () => {
    expect(estimateEpley1Rm(80, 1)).toBe(80)
  })

  it('calculates Epley 1RM for multi-rep sets rounded to 2 decimals', () => {
    expect(estimateEpley1Rm(100, 5)).toBe(116.67)
    expect(estimateEpley1Rm(17, 6)).toBe(20.4)
  })
})

describe('buildSessionPrescription', () => {
  it('builds week 1 (5/5/5+) warmup, main and FSL sets', () => {
    const prescription = buildSessionPrescription(100, 1)

    expect(prescription.warmup.map((s) => s.targetWeightKg)).toEqual([40, 50, 60])
    expect(prescription.main.map((s) => s.targetWeightKg)).toEqual([65, 75, 85])
    expect(prescription.main.map((s) => s.targetReps)).toEqual([5, 5, 5])
    expect(prescription.main.map((s) => s.isAmrap)).toEqual([false, false, true])
    expect(prescription.fsl).toHaveLength(5)
    expect(prescription.fsl.every((s) => s.targetWeightKg === 65 && s.targetReps === 5)).toBe(true)
  })

  it('builds week 2 (3/3/3+) and week 3 (5/3/1+) with custom increment', () => {
    const week2 = buildSessionPrescription(100, 2)
    expect(week2.main.map((s) => s.percentage)).toEqual([0.7, 0.8, 0.9])
    expect(week2.main.map((s) => s.targetReps)).toEqual([3, 3, 3])
    expect(week2.fsl[0].targetWeightKg).toBe(70)

    const week3 = buildSessionPrescription(18, 3, { incrementKg: 0.5 })
    expect(week3.main.map((s) => s.percentage)).toEqual([0.75, 0.85, 0.95])
    expect(week3.main.map((s) => s.targetWeightKg)).toEqual([13.5, 15.5, 17])
    expect(week3.main[2].isAmrap).toBe(true)
    expect(week3.fsl).toHaveLength(5)
    expect(week3.fsl[0].targetWeightKg).toBe(13.5)
  })

  it('omits AMRAP and FSL by default on week 4 deload', () => {
    const deload = buildSessionPrescription(100, 4)

    expect(deload.main.map((s) => s.percentage)).toEqual([0.4, 0.5, 0.6])
    expect(deload.main.every((s) => !s.isAmrap)).toBe(true)
    expect(deload.fsl).toEqual([])
  })
})

describe('shouldSuggestTmRecalibration', () => {
  it('triggers above threshold for working weeks 1-3', () => {
    expect(shouldSuggestTmRecalibration(1, 9)).toBe(false)
    expect(shouldSuggestTmRecalibration(1, 10)).toBe(true)

    expect(shouldSuggestTmRecalibration(2, 7)).toBe(false)
    expect(shouldSuggestTmRecalibration(2, 8)).toBe(true)

    expect(shouldSuggestTmRecalibration(3, 5)).toBe(false)
    expect(shouldSuggestTmRecalibration(3, 6)).toBe(true)
  })

  it('never suggests recalibration on week 4 deload or invalid reps', () => {
    expect(shouldSuggestTmRecalibration(4, 15)).toBe(false)
    expect(shouldSuggestTmRecalibration(1, 0)).toBe(false)
  })
})

describe('computeAssistanceCompletionRatio', () => {
  it('returns 0 for empty assistance', () => {
    expect(computeAssistanceCompletionRatio([])).toBe(0)
  })

  it('calculates completion across weighted, bodyweight and isometric required exercises while ignoring skipped optional ones', () => {
    const assistance: AssistanceExerciseLog[] = [
      {
        id: 'pushups',
        name: 'Flexiones',
        mode: 'reps',
        isBodyweight: true,
        targetSets: 3,
        targetRepsOrSec: 12,
        sets: [
          { setNumber: 1, completed: true, reps: 12 },
          { setNumber: 2, completed: true, reps: 12 },
          { setNumber: 3, completed: false, reps: 0 },
        ],
      },
      {
        id: 'plank',
        name: 'Plancha frontal',
        mode: 'isometric',
        isBodyweight: true,
        targetSets: 2,
        targetRepsOrSec: 45,
        sets: [
          { setNumber: 1, completed: true, durationSec: 45 },
          { setNumber: 2, completed: true, durationSec: 45 },
        ],
      },
      {
        id: 'curls',
        name: 'Curl bíceps (opcional)',
        mode: 'reps',
        isOptional: true,
        targetSets: 2,
        targetRepsOrSec: 15,
        sets: [
          { setNumber: 1, completed: false },
          { setNumber: 2, completed: false },
        ],
      },
    ]

    // 4 of 5 required sets completed = 0.8 (optional skipped sets do not penalize)
    expect(computeAssistanceCompletionRatio(assistance)).toBe(0.8)
  })

  it('evaluates optional exercises when no required exercises exist', () => {
    const optionalOnly: AssistanceExerciseLog[] = [
      {
        id: 'facepull',
        name: 'Face pull',
        mode: 'reps',
        isOptional: true,
        targetSets: 2,
        targetRepsOrSec: 15,
        sets: [
          { setNumber: 1, completed: true, reps: 15 },
          { setNumber: 2, completed: false },
        ],
      },
    ]

    expect(computeAssistanceCompletionRatio(optionalOnly)).toBe(0.5)
  })
})

describe('calculateSessionXp and calculateLevelFromXp', () => {
  it('rewards warmup, main, capped AMRAP bonus, FSL, assistance and cooldown', () => {
    const fullAssistance: AssistanceExerciseLog[] = [
      {
        id: 'row',
        name: 'Remo mancuerna',
        mode: 'reps',
        targetSets: 2,
        targetRepsOrSec: 10,
        sets: [
          { setNumber: 1, completed: true, reps: 10, weightKg: 10 },
          { setNumber: 2, completed: true, reps: 10, weightKg: 10 },
        ],
      },
    ]

    // Week 3 target 1 rep; 10 reps => 9 extra reps => capped at 30 XP
    const session = makeSampleSession({
      week: 3,
      topSetReps: 10,
      assistance: fullAssistance,
      cooldownDone: true,
    })

    // base 50 + warmup 15 + main 60 + amrap 30 + fsl 50 + assistance 40 + cooldown 15 = 260
    expect(calculateSessionXp(session)).toBe(260)
  })

  it('does not add AMRAP bonus during week 4 deload', () => {
    const deload = makeSampleSession({
      week: 4,
      topSetReps: 12,
      assistance: [],
      cooldownDone: false,
    })

    // base 50 + warmup 15 + main 60 + fsl 0 + assistance 0 + cooldown 0 = 125
    expect(calculateSessionXp(deload)).toBe(125)
  })

  it('computes levels consistently from total XP', () => {
    expect(calculateLevelFromXp(-50)).toBe(1)
    expect(calculateLevelFromXp(0)).toBe(1)
    expect(calculateLevelFromXp(XP_PER_LEVEL - 1)).toBe(1)
    expect(calculateLevelFromXp(XP_PER_LEVEL)).toBe(2)
    expect(calculateLevelFromXp(XP_PER_LEVEL * 3 + 10)).toBe(4)
  })
})

describe('evaluateBadges', () => {
  it('unlocks matching badges and preserves existing unlocked timestamps', () => {
    const fullAssistance: AssistanceExerciseLog[] = [
      {
        id: 'plank',
        name: 'Plancha',
        mode: 'isometric',
        isBodyweight: true,
        targetSets: 1,
        targetRepsOrSec: 60,
        sets: [{ setNumber: 1, completed: true, durationSec: 60 }],
      },
    ]

    const sessions: WorkoutSession[] = [
      makeSampleSession({ id: 's1', cycle: 1, week: 1, topSetReps: 7 }),
      makeSampleSession({ id: 's2', cycle: 1, week: 2, topSetReps: 5 }),
      makeSampleSession({
        id: 's3',
        cycle: 1,
        week: 3,
        topSetReps: 7,
        assistance: fullAssistance,
      }),
      makeSampleSession({ id: 's4', cycle: 1, week: 4, topSetReps: 5 }),
    ]

    const badges = evaluateBadges({
      sessions,
      currentStreak: 3,
      existingBadges: [
        {
          id: 'first_session',
          name: 'Primera sesión',
          description: 'Registraste tu primera sesión 5/3/1.',
          unlockedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      nowIso: '2026-12-08T12:00:00.000Z',
    })

    const ids = badges.map((badge) => badge.id)
    expect(ids).toEqual([
      'first_session',
      'amrap_crusher',
      'full_fsl',
      'assistance_hero',
      'streak_3',
      'deload_master',
      'cycle_complete',
    ])

    const firstBadge = badges.find((b) => b.id === 'first_session')
    const cycleBadge = badges.find((b) => b.id === 'cycle_complete')
    expect(firstBadge?.unlockedAt).toBe('2026-12-01T10:00:00.000Z')
    expect(cycleBadge?.unlockedAt).toBe('2026-12-08T12:00:00.000Z')
  })

  it('retains previously unlocked streak badges even if current streak resets', () => {
    const badges = evaluateBadges({
      sessions: [makeSampleSession({ id: 's1', week: 1, topSetReps: 5, fslSets: [] })],
      currentStreak: 1,
      existingBadges: [
        {
          id: 'streak_7',
          name: 'Racha de 7',
          description: 'Alcanzaste una racha de 7 sesiones consecutivas.',
          unlockedAt: '2026-11-20T10:00:00.000Z',
        },
      ],
      nowIso: '2026-12-08T12:00:00.000Z',
    })

    expect(badges.map((b) => b.id)).toEqual(['first_session', 'streak_7'])
    expect(badges.find((b) => b.id === 'streak_7')?.unlockedAt).toBe(
      '2026-11-20T10:00:00.000Z',
    )
  })
})
