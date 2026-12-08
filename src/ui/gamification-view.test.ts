import { describe, expect, it } from 'vitest'
import { XP_PER_LEVEL } from '../domain/rules'
import type { GamificationProfile, LiftProfile } from '../domain/types'
import {
  buildBadgeGallery,
  buildLiftOneRmSummaries,
  buildXpLevelProgress,
  getForceRankTitle,
  getTmRecalibrationAlert,
} from './gamification-view'
import {
  createSessionDraft,
  toggleDraftSet,
  updateDraftAmrapReps,
} from './session-draft'

const BENCH_PROFILE: LiftProfile = {
  lift: 'Press banca',
  rm_kg: 20,
  tm_kg: 18,
  incrementKg: 0.5,
  currentCycle: 1,
  currentWeek: 3,
  updatedAt: '2026-12-08T09:00:00.000Z',
}

describe('gamification-view helpers', () => {
  it('computes XP level progress cleanly across boundaries and invalid inputs', () => {
    expect(buildXpLevelProgress(-10)).toEqual({
      level: 1,
      rankTitle: 'Iniciado',
      totalXp: 0,
      xpIntoLevel: 0,
      xpPerLevel: XP_PER_LEVEL,
      xpToNextLevel: XP_PER_LEVEL,
      progressPercent: 0,
    })

    expect(buildXpLevelProgress(XP_PER_LEVEL - 1).progressPercent).toBe(99)
    expect(buildXpLevelProgress(XP_PER_LEVEL)).toEqual({
      level: 2,
      rankTitle: 'Iniciado',
      totalXp: XP_PER_LEVEL,
      xpIntoLevel: 0,
      xpPerLevel: XP_PER_LEVEL,
      xpToNextLevel: XP_PER_LEVEL,
      progressPercent: 0,
    })

    expect(buildXpLevelProgress(XP_PER_LEVEL + 125)).toEqual({
      level: 2,
      rankTitle: 'Iniciado',
      totalXp: XP_PER_LEVEL + 125,
      xpIntoLevel: 125,
      xpPerLevel: XP_PER_LEVEL,
      xpToNextLevel: XP_PER_LEVEL - 125,
      progressPercent: 50,
    })
  })

  it('maps levels to Force-inspired rank titles deterministically', () => {
    expect(getForceRankTitle(0)).toBe('Iniciado')
    expect(getForceRankTitle(1)).toBe('Iniciado')
    expect(getForceRankTitle(2)).toBe('Iniciado')
    expect(getForceRankTitle(3)).toBe('Aprendiz')
    expect(getForceRankTitle(4)).toBe('Aprendiz')
    expect(getForceRankTitle(5)).toBe('Caballero')
    expect(getForceRankTitle(7)).toBe('Caballero')
    expect(getForceRankTitle(8)).toBe('Maestro')
    expect(getForceRankTitle(10)).toBe('Maestro')
    expect(getForceRankTitle(11)).toBe('Señor Oscuro')
    expect(getForceRankTitle(25)).toBe('Señor Oscuro')
  })

  it('builds the complete 8-badge gallery preserving unlocked timestamps', () => {
    const gallery = buildBadgeGallery([
      {
        id: 'first_session',
        name: 'Primera sesión',
        description: 'Registraste tu primera sesión 5/3/1.',
        unlockedAt: '2026-12-06T18:30:00.000Z',
      },
      {
        id: 'amrap_crusher',
        name: 'Rompe AMRAP',
        description: 'Superaste el umbral.',
        unlockedAt: '2026-12-08T10:00:00.000Z',
      },
    ])

    expect(gallery).toHaveLength(8)
    expect(gallery.filter((b) => b.unlocked).map((b) => b.id)).toEqual([
      'first_session',
      'amrap_crusher',
    ])
    expect(gallery[0].unlockedAt).toBe('2026-12-06T18:30:00.000Z')
    expect(gallery.find((b) => b.id === 'streak_7')?.unlocked).toBe(false)
  })

  it('summarizes best estimated 1RM for all 4 lifts', () => {
    const profile: GamificationProfile = {
      id: 'default',
      totalXp: 300,
      level: 2,
      currentStreak: 2,
      longestStreak: 3,
      sessionsCompleted: 2,
      lastSessionDate: '2026-12-08',
      bestEstimated1RmKg: {
        Deadlift: 21.53,
        'Press banca': 20.97,
      },
      unlockedBadges: [],
      updatedAt: '2026-12-08T12:00:00.000Z',
    }

    const summary = buildLiftOneRmSummaries(profile)
    expect(summary).toEqual([
      { lift: 'Deadlift', bestEstimated1RmKg: 21.53 },
      { lift: 'Press banca', bestEstimated1RmKg: 20.97 },
      { lift: 'Sentadilla', bestEstimated1RmKg: null },
      { lift: 'Press militar', bestEstimated1RmKg: null },
    ])

    expect(
      buildLiftOneRmSummaries(null).every(
        (item) => item.bestEstimated1RmKg === null,
      ),
    ).toBe(true)
  })

  it('triggers TM recalibration alert only when completed AMRAP reps meet threshold and never on deload', () => {
    // Week 3 threshold is 6 reps
    let week3 = createSessionDraft(BENCH_PROFILE, { week: 3, date: '2026-12-08' })
    expect(getTmRecalibrationAlert(week3).shouldSuggest).toBe(false)

    week3 = updateDraftAmrapReps(week3, 5)
    expect(getTmRecalibrationAlert(week3).shouldSuggest).toBe(false)

    week3 = updateDraftAmrapReps(week3, 6)
    expect(getTmRecalibrationAlert(week3)).toEqual({
      shouldSuggest: true,
      thresholdReps: 6,
      achievedReps: 6,
    })

    // Unchecking the AMRAP set hides the alert immediately
    week3 = toggleDraftSet(week3, 'main', 'main-3')
    expect(getTmRecalibrationAlert(week3).shouldSuggest).toBe(false)

    // Week 4 deload never triggers recalibration
    const week4 = createSessionDraft(BENCH_PROFILE, { week: 4, date: '2026-12-08' })
    expect(getTmRecalibrationAlert(week4)).toEqual({
      shouldSuggest: false,
      thresholdReps: null,
      achievedReps: 0,
    })
  })
})
