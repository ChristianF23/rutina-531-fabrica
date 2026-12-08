import { describe, expect, it } from 'vitest'
import { calculateSessionXp, estimateEpley1Rm } from '../domain/rules'
import type { LiftProfile } from '../domain/types'
import {
  buildDraftPreview,
  buildWorkoutSessionFromDraft,
  createSessionDraft,
  toggleAssistanceSet,
  toggleDraftSet,
  updateAssistanceSetValue,
  updateDraftAmrapReps,
} from './session-draft'

const DEADLIFT_PROFILE: LiftProfile = {
  lift: 'Deadlift',
  rm_kg: 20,
  tm_kg: 18,
  incrementKg: 0.5,
  currentCycle: 1,
  currentWeek: 3,
  updatedAt: '2026-12-08T09:00:00.000Z',
}

describe('session-draft helpers', () => {
  it('creates a week 3 draft with prescribed warmup, main AMRAP, FSL and lift assistance', () => {
    const draft = createSessionDraft(DEADLIFT_PROFILE, { date: '2026-12-08' })

    expect(draft.lift).toBe('Deadlift')
    expect(draft.cycle).toBe(1)
    expect(draft.week).toBe(3)
    expect(draft.warmupSets.map((s) => s.weightKg)).toEqual([7, 9, 11])
    expect(draft.mainSets.map((s) => s.weightKg)).toEqual([13.5, 15.5, 17])
    expect(draft.mainSets[2].isAmrap).toBe(true)
    expect(draft.fslSets).toHaveLength(5)
    expect(draft.fslSets.every((s) => s.weightKg === 13.5 && !s.completed)).toBe(
      true,
    )
    expect(draft.topSetReps).toBe(1)
    expect(draft.assistance.some((a) => a.isBodyweight)).toBe(true)
    expect(draft.assistance.some((a) => a.mode === 'isometric')).toBe(true)
    expect(draft.assistance.some((a) => a.isOptional)).toBe(true)
  })

  it('omits FSL sets and AMRAP on week 4 deload', () => {
    const deloadDraft = createSessionDraft(DEADLIFT_PROFILE, {
      week: 4,
      date: '2026-12-08',
    })

    expect(deloadDraft.fslSets).toEqual([])
    expect(deloadDraft.mainSets.every((s) => !s.isAmrap)).toBe(true)
  })

  it('toggles sets, updates AMRAP reps and computes preview via domain rules', () => {
    let draft = createSessionDraft(DEADLIFT_PROFILE, { date: '2026-12-08' })

    draft = toggleDraftSet(draft, 'warmup', 'warmup-1')
    draft = toggleDraftSet(draft, 'main', 'main-1')
    draft = toggleDraftSet(draft, 'main', 'main-2')
    draft = updateDraftAmrapReps(draft, 8)
    draft = toggleDraftSet(draft, 'fsl', 'fsl-1')

    expect(draft.warmupSets[0].completed).toBe(true)
    expect(draft.mainSets[2].completed).toBe(true)
    expect(draft.mainSets[2].completedReps).toBe(8)
    expect(draft.topSetReps).toBe(8)
    expect(draft.fslSets[0].completed).toBe(true)

    const preview = buildDraftPreview(draft)
    expect(preview.estimated1RmKg).toBe(estimateEpley1Rm(17, 8))
    expect(preview.completedSetsCount).toBe(5)
    expect(preview.totalSetsCount).toBe(11)
    expect(preview.xpEarned).toBe(calculateSessionXp(draft))
  })

  it('updates weighted, bodyweight and isometric assistance sets accurately', () => {
    let draft = createSessionDraft(DEADLIFT_PROFILE, { date: '2026-12-08' })

    // Toggle isometric plank set 1 -> auto-fills target 45s
    draft = toggleAssistanceSet(draft, 'deadlift-front-plank', 1)
    const plank = draft.assistance.find((e) => e.id === 'deadlift-front-plank')
    expect(plank?.sets[0].completed).toBe(true)
    expect(plank?.sets[0].durationSec).toBe(45)

    // Update isometric duration manually -> marks completed
    draft = updateAssistanceSetValue(draft, 'deadlift-front-plank', 2, 60)
    const plankAfter = draft.assistance.find(
      (e) => e.id === 'deadlift-front-plank',
    )
    expect(plankAfter?.sets[1].completed).toBe(true)
    expect(plankAfter?.sets[1].durationSec).toBe(60)

    // Toggle bodyweight glute bridge set 1 -> auto-fills target 15 reps
    draft = toggleAssistanceSet(draft, 'deadlift-glute-bridge', 1)
    const bridge = draft.assistance.find(
      (e) => e.id === 'deadlift-glute-bridge',
    )
    expect(bridge?.sets[0].completed).toBe(true)
    expect(bridge?.sets[0].reps).toBe(15)
  })

  it('builds a clean WorkoutSession from draft with trimmed notes and domain metrics', () => {
    let draft = createSessionDraft(DEADLIFT_PROFILE, { date: '2026-12-08' })
    draft = updateDraftAmrapReps(draft, 7)
    draft = {
      ...draft,
      cooldownDone: true,
      cooldownNotes: '  Movilidad de cadera 5 min  ',
      notes: '  Peso ligero y controlado  ',
    }

    const session = buildWorkoutSessionFromDraft(draft, {
      id: 'session-deadlift-test',
      createdAt: '2026-12-08T14:00:00.000Z',
    })

    expect(session.id).toBe('session-deadlift-test')
    expect(session.topSetReps).toBe(7)
    expect(session.estimated1RmKg).toBe(estimateEpley1Rm(17, 7))
    expect(session.xpEarned).toBe(calculateSessionXp(session))
    expect(session.cooldownDone).toBe(true)
    expect(session.cooldownNotes).toBe('Movilidad de cadera 5 min')
    expect(session.notes).toBe('Peso ligero y controlado')
  })

  it('drops AMRAP bonus XP and 1RM in preview when the AMRAP set is unchecked', () => {
    let draft = createSessionDraft(DEADLIFT_PROFILE, { date: '2026-12-08' })
    draft = updateDraftAmrapReps(draft, 8)
    expect(buildDraftPreview(draft).estimated1RmKg).toBeGreaterThan(0)

    // Uncheck the AMRAP set -> preview XP must match session with topSetReps = 0
    draft = toggleDraftSet(draft, 'main', 'main-3')
    const preview = buildDraftPreview(draft)
    expect(preview.estimated1RmKg).toBe(0)
    expect(preview.xpEarned).toBe(
      calculateSessionXp({
        ...draft,
        topSetReps: 0,
      }),
    )

    const built = buildWorkoutSessionFromDraft(draft, {
      id: 'session-unchecked-amrap',
      createdAt: '2026-12-08T14:05:00.000Z',
    })
    expect(built.topSetReps).toBe(0)
    expect(built.xpEarned).toBe(preview.xpEarned)
  })
})
