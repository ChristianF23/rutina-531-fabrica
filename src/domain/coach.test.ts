import { describe, expect, it } from 'vitest'
import {
  evaluateCycleGoalProgress,
  evaluateLiftTmAdvice,
  recommendAssistanceByEquipment,
} from './coach'
import type {
  CycleGoal,
  EquipmentInventory,
  GamificationProfile,
  LiftName,
  LiftProfile,
  WeekNumber,
  WorkoutSession,
} from './types'

function makeProfile(overrides: Partial<LiftProfile> = {}): LiftProfile {
  return {
    lift: 'Sentadilla',
    rm_kg: 110,
    tm_kg: 100,
    incrementKg: 2.5,
    currentCycle: 1,
    currentWeek: 1,
    updatedAt: '2026-04-01T10:00:00.000Z',
    ...overrides,
  }
}

function makeSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  const week: WeekNumber = overrides.week ?? 1
  const targetReps = week === 1 ? 5 : week === 2 ? 3 : week === 3 ? 1 : 5
  const topWeightKg = week === 1 ? 85 : week === 2 ? 90 : week === 3 ? 95 : 60
  const topSetReps = overrides.topSetReps ?? targetReps

  return {
    id: 'session-1',
    date: '2026-04-02',
    lift: 'Sentadilla',
    cycle: 1,
    week,
    rm_kg: 110,
    tm_kg: 100,
    warmupSets: [],
    mainSets: [
      {
        setId: 'main-3',
        category: 'main',
        setNumber: 3,
        percentage: week === 1 ? 0.85 : week === 2 ? 0.9 : week === 3 ? 0.95 : 0.6,
        weightKg: topWeightKg,
        targetReps,
        completedReps: topSetReps,
        completed: true,
        isAmrap: week !== 4,
      },
    ],
    fslSets: [],
    topSetReps,
    estimated1RmKg: 100,
    assistance: [],
    cooldownDone: true,
    xpEarned: 120,
    createdAt: '2026-04-02T10:00:00.000Z',
    ...overrides,
  }
}

function makeEquipment(
  overrides: Partial<EquipmentInventory> = {},
): EquipmentInventory {
  return {
    id: 'default',
    barWeightKg: 20,
    platePairs: [
      { weightKg: 20, pairs: 2 },
      { weightKg: 10, pairs: 2 },
      { weightKg: 5, pairs: 2 },
    ],
    hasDumbbells: false,
    hasBands: false,
    hasBench: false,
    hasRack: false,
    hasPullupBar: false,
    updatedAt: '2026-04-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('evaluateLiftTmAdvice', () => {
  it('returns maintain when there are no working sessions (or only week 4 deload)', () => {
    const profile = makeProfile({ lift: 'Deadlift', tm_kg: 120 })
    const deloadOnly = [makeSession({ lift: 'Deadlift', week: 4, topSetReps: 5 })]

    const emptyAdvice = evaluateLiftTmAdvice(profile, [])
    expect(emptyAdvice.action).toBe('maintain')
    expect(emptyAdvice.suggestedDeltaKg).toBe(0)
    expect(emptyAdvice.suggestedNextTmKg).toBe(120)
    expect(emptyAdvice.rationale).toMatch(/semanas 1–3/i)

    const deloadAdvice = evaluateLiftTmAdvice(profile, deloadOnly)
    expect(deloadAdvice.action).toBe('maintain')
    expect(deloadAdvice.suggestedDeltaKg).toBe(0)
  })

  it('recommends deload_or_reduce (~10% drop) when topSetReps is below targetReps', () => {
    const profile = makeProfile({ lift: 'Sentadilla', tm_kg: 100, incrementKg: 2.5 })
    const sessions = [
      makeSession({
        lift: 'Sentadilla',
        week: 1,
        topSetReps: 4,
      }),
    ]

    const advice = evaluateLiftTmAdvice(profile, sessions)
    expect(advice.action).toBe('deload_or_reduce')
    expect(advice.suggestedNextTmKg).toBe(90)
    expect(advice.suggestedDeltaKg).toBe(-10)
    expect(advice.recentAmrapSummary).toContain('4 reps')
  })

  it('recommends increase_aggressive when topSetReps >= threshold + 3', () => {
    const profile = makeProfile({ lift: 'Sentadilla', tm_kg: 100, incrementKg: 2.5 })
    // Week 1 threshold is 10 -> 14 reps triggers aggressive increase
    // Epley(85, 14) = 85 * (1 + 14/30) = 124.67 -> 90% = 112.2 -> rounded 2.5 = 112.5 kg
    // 2x standard (+10 kg) = 110 kg -> max(110, 112.5) = 112.5 kg
    const sessions = [
      makeSession({
        lift: 'Sentadilla',
        week: 1,
        topSetReps: 14,
      }),
    ]

    const advice = evaluateLiftTmAdvice(profile, sessions)
    expect(advice.action).toBe('increase_aggressive')
    expect(advice.suggestedNextTmKg).toBe(112.5)
    expect(advice.suggestedDeltaKg).toBe(12.5)
  })

  it('recommends increase_standard with +5 kg for lower body and +2.5 kg for upper body', () => {
    const squatProfile = makeProfile({ lift: 'Sentadilla', tm_kg: 100, incrementKg: 2.5 })
    const squatAdvice = evaluateLiftTmAdvice(squatProfile, [
      makeSession({ lift: 'Sentadilla', week: 2, topSetReps: 9 }), // threshold 8, < 11
    ])
    expect(squatAdvice.action).toBe('increase_standard')
    expect(squatAdvice.suggestedDeltaKg).toBe(5)
    expect(squatAdvice.suggestedNextTmKg).toBe(105)

    const benchProfile = makeProfile({ lift: 'Press banca', tm_kg: 80, incrementKg: 2.5 })
    const benchAdvice = evaluateLiftTmAdvice(benchProfile, [
      makeSession({ lift: 'Press banca', week: 3, topSetReps: 7 }), // threshold 6, < 9
    ])
    expect(benchAdvice.action).toBe('increase_standard')
    expect(benchAdvice.suggestedDeltaKg).toBe(2.5)
    expect(benchAdvice.suggestedNextTmKg).toBe(82.5)
  })

  it('uses smaller standard increments (+2 kg lower / +1 kg upper) when tm_kg < 30', () => {
    const lightPress = makeProfile({
      lift: 'Press militar',
      tm_kg: 24,
      incrementKg: 1,
    })
    const pressAdvice = evaluateLiftTmAdvice(lightPress, [
      makeSession({ lift: 'Press militar', week: 1, tm_kg: 24, topSetReps: 10 }),
    ])
    expect(pressAdvice.action).toBe('increase_standard')
    expect(pressAdvice.suggestedDeltaKg).toBe(1)
    expect(pressAdvice.suggestedNextTmKg).toBe(25)

    const lightDeadlift = makeProfile({
      lift: 'Deadlift',
      tm_kg: 28,
      incrementKg: 1,
    })
    const dlAdvice = evaluateLiftTmAdvice(lightDeadlift, [
      makeSession({ lift: 'Deadlift', week: 1, tm_kg: 28, topSetReps: 11 }),
    ])
    expect(dlAdvice.action).toBe('increase_standard')
    expect(dlAdvice.suggestedDeltaKg).toBe(2)
    expect(dlAdvice.suggestedNextTmKg).toBe(30)
  })

  it('recommends maintain when targetReps <= topSetReps < threshold and picks latest working session', () => {
    const profile = makeProfile({ lift: 'Press banca', tm_kg: 80, incrementKg: 2.5 })
    const sessions = [
      makeSession({
        id: 'old-session',
        date: '2026-04-01',
        lift: 'Press banca',
        week: 1,
        topSetReps: 12,
        createdAt: '2026-04-01T10:00:00.000Z',
      }),
      makeSession({
        id: 'latest-working',
        date: '2026-04-08',
        lift: 'Press banca',
        week: 2,
        topSetReps: 5, // target 3, threshold 8 -> maintain
        createdAt: '2026-04-08T10:00:00.000Z',
      }),
      makeSession({
        id: 'later-deload',
        date: '2026-04-15',
        lift: 'Press banca',
        week: 4,
        topSetReps: 5,
        createdAt: '2026-04-15T10:00:00.000Z',
      }),
      makeSession({
        id: 'other-lift',
        date: '2026-04-20',
        lift: 'Deadlift',
        week: 1,
        topSetReps: 2,
        createdAt: '2026-04-20T10:00:00.000Z',
      }),
    ]

    const advice = evaluateLiftTmAdvice(profile, sessions)
    expect(advice.action).toBe('maintain')
    expect(advice.suggestedDeltaKg).toBe(0)
    expect(advice.suggestedNextTmKg).toBe(80)
    expect(advice.recentAmrapSummary).toContain('2026-04-08')
  })
})

describe('recommendAssistanceByEquipment', () => {
  it('returns only bodyweight exercises across all 3 categories when equipment is minimal', () => {
    const minimal = makeEquipment({
      barWeightKg: 0,
      platePairs: [],
      hasDumbbells: false,
      hasBands: false,
      hasBench: false,
      hasRack: false,
      hasPullupBar: false,
    })

    const suggestions = recommendAssistanceByEquipment('Press banca', minimal)
    const categories = new Set(suggestions.map((item) => item.category))

    expect(categories).toEqual(new Set(['push', 'pull', 'legs_core']))
    expect(suggestions.length).toBeGreaterThanOrEqual(3)
    expect(suggestions.length).toBeLessThanOrEqual(6)

    for (const item of suggestions) {
      expect(item.equipmentLabel).toBe('Peso corporal')
    }
  })

  it('never recommends unavailable accessories when only barbell is present', () => {
    const barbellOnly = makeEquipment({
      barWeightKg: 20,
      hasDumbbells: false,
      hasBands: false,
      hasBench: false,
      hasRack: false,
      hasPullupBar: false,
    })

    const lifts: LiftName[] = [
      'Deadlift',
      'Press banca',
      'Sentadilla',
      'Press militar',
    ]

    for (const lift of lifts) {
      const suggestions = recommendAssistanceByEquipment(lift, barbellOnly)
      for (const item of suggestions) {
        expect(item.equipmentLabel).not.toMatch(
          /Mancuernas|Bandas|Banco|Rack|Barra de dominadas/i,
        )
      }
    }
  })

  it('leverages full equipment and returns deterministic recommendations', () => {
    const full = makeEquipment({
      barWeightKg: 20,
      hasDumbbells: true,
      hasBands: true,
      hasBench: true,
      hasRack: true,
      hasPullupBar: true,
    })

    const first = recommendAssistanceByEquipment('Sentadilla', full)
    const second = recommendAssistanceByEquipment('Sentadilla', full)

    expect(first).toEqual(second)
    expect(first.filter((item) => item.category === 'push').length).toBe(2)
    expect(first.filter((item) => item.category === 'pull').length).toBe(2)
    expect(first.filter((item) => item.category === 'legs_core').length).toBe(2)
    expect(
      first.some((item) => item.equipmentLabel.includes('Mancuernas')),
    ).toBe(true)
    expect(
      first.some((item) => item.equipmentLabel.includes('Barra de dominadas')),
    ).toBe(true)
  })
})

describe('evaluateCycleGoalProgress', () => {
  it('computes session progress, cycle completion and 1RM lift targets combining sessions and gamification', () => {
    const goal: CycleGoal = {
      id: 'cycle-2',
      cycle: 2,
      targetSessions: 16,
      target1RmByLift: {
        Deadlift: 150,
        'Press banca': 100,
        Sentadilla: 130,
      },
      rewardTitle: 'Cena especial post-ciclo',
      rewardNotes: 'Solo si completo las 16 sesiones sin saltar deload.',
      updatedAt: '2026-04-01T10:00:00.000Z',
    }

    const sessions: WorkoutSession[] = [
      makeSession({ id: 'c1-1', cycle: 1, lift: 'Deadlift', estimated1RmKg: 140 }),
      makeSession({ id: 'c2-1', cycle: 2, lift: 'Deadlift', estimated1RmKg: 155 }),
      makeSession({ id: 'c2-2', cycle: 2, lift: 'Press banca', estimated1RmKg: 90 }),
      makeSession({ id: 'c2-3', cycle: 2, lift: 'Sentadilla', estimated1RmKg: 100 }),
      makeSession({ id: 'c2-4', cycle: 2, lift: 'Press militar', estimated1RmKg: 60 }),
    ]

    const gamification: GamificationProfile = {
      id: 'main',
      totalXp: 500,
      level: 3,
      currentStreak: 4,
      longestStreak: 4,
      sessionsCompleted: 5,
      bestEstimated1RmKg: {
        Deadlift: 145, // session has 155 -> should use 155
        'Press banca': 95, // gamification has 95 -> should use 95
      },
      unlockedBadges: [],
      updatedAt: '2026-04-10T10:00:00.000Z',
    }

    const progress = evaluateCycleGoalProgress(goal, sessions, gamification)
    expect(progress.cycle).toBe(2)
    expect(progress.completedSessions).toBe(4)
    expect(progress.targetSessions).toBe(16)
    expect(progress.sessionProgressPercent).toBe(25)
    expect(progress.isCycleComplete).toBe(false)
    expect(progress.rewardTitle).toBe('Cena especial post-ciclo')
    expect(progress.rewardNotes).toBe(
      'Solo si completo las 16 sesiones sin saltar deload.',
    )

    expect(progress.liftTargets).toEqual([
      {
        lift: 'Deadlift',
        currentBest1RmKg: 155,
        target1RmKg: 150,
        reached: true,
        progressPercent: 100,
      },
      {
        lift: 'Press banca',
        currentBest1RmKg: 95,
        target1RmKg: 100,
        reached: false,
        progressPercent: 95,
      },
      {
        lift: 'Sentadilla',
        currentBest1RmKg: 100,
        target1RmKg: 130,
        reached: false,
        progressPercent: 76,
      },
    ])
  })

  it('marks cycle complete and caps sessionProgressPercent at 100 when completedSessions >= targetSessions', () => {
    const goal: CycleGoal = {
      id: 'cycle-1',
      cycle: 1,
      targetSessions: 2,
      target1RmByLift: {
        'Press militar': 65,
      },
      rewardTitle: 'Cinturón nuevo',
      updatedAt: '2026-04-01T10:00:00.000Z',
    }

    const sessions: WorkoutSession[] = [
      makeSession({ id: 's1', cycle: 1, lift: 'Press militar', estimated1RmKg: 65 }),
      makeSession({ id: 's2', cycle: 1, lift: 'Deadlift', estimated1RmKg: 140 }),
      makeSession({ id: 's3', cycle: 1, lift: 'Sentadilla', estimated1RmKg: 120 }),
    ]

    const progress = evaluateCycleGoalProgress(goal, sessions, null)
    expect(progress.completedSessions).toBe(3)
    expect(progress.sessionProgressPercent).toBe(100)
    expect(progress.isCycleComplete).toBe(true)
    expect(progress.liftTargets).toEqual([
      {
        lift: 'Press militar',
        currentBest1RmKg: 65,
        target1RmKg: 65,
        reached: true,
        progressPercent: 100,
      },
    ])
  })
})
