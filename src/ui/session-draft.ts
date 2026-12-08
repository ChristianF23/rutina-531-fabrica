import {
  buildSessionPrescription,
  calculateSessionXp,
  estimateEpley1Rm,
} from '../domain/rules'
import type {
  AssistanceExerciseLog,
  BlockDurationsSec,
  CompletedSetEntry,
  LiftName,
  LiftProfile,
  PrescribedSet,
  SetCategory,
  WeekNumber,
  WorkoutSession,
} from '../domain/types'
import { createAssistanceTemplate } from '../storage/seed-routine'

export interface SessionDraft {
  lift: LiftName
  cycle: number
  week: WeekNumber
  rm_kg: number
  tm_kg: number
  date: string
  warmupSets: CompletedSetEntry[]
  mainSets: CompletedSetEntry[]
  fslSets: CompletedSetEntry[]
  topSetReps: number
  assistance: AssistanceExerciseLog[]
  cooldownDone: boolean
  cooldownNotes: string
  notes: string
}

export interface SessionDraftPreview {
  estimated1RmKg: number
  xpEarned: number
  completedSetsCount: number
  totalSetsCount: number
}

function getLocalDateIso(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toInitialSetEntries(sets: PrescribedSet[]): CompletedSetEntry[] {
  return sets.map((set) => ({
    setId: set.id,
    category: set.category,
    setNumber: set.setNumber,
    percentage: set.percentage,
    weightKg: set.targetWeightKg,
    targetReps: set.targetReps,
    completedReps: set.targetReps,
    completed: false,
    isAmrap: set.isAmrap,
  }))
}

function findAmrapSet(
  mainSets: CompletedSetEntry[],
): CompletedSetEntry | undefined {
  return (
    mainSets.find((set) => set.isAmrap) ?? mainSets[mainSets.length - 1]
  )
}

export function createSessionDraft(
  profile: LiftProfile,
  options: {
    cycle?: number
    week?: WeekNumber
    date?: string
  } = {},
): SessionDraft {
  const cycle = Math.max(1, options.cycle ?? profile.currentCycle)
  const week = options.week ?? profile.currentWeek
  const prescription = buildSessionPrescription(profile.tm_kg, week, {
    incrementKg: profile.incrementKg,
  })
  const mainSets = toInitialSetEntries(prescription.main)
  const amrapSet = findAmrapSet(mainSets)

  return {
    lift: profile.lift,
    cycle,
    week,
    rm_kg: profile.rm_kg,
    tm_kg: profile.tm_kg,
    date: options.date ?? getLocalDateIso(),
    warmupSets: toInitialSetEntries(prescription.warmup),
    mainSets,
    fslSets: toInitialSetEntries(prescription.fsl),
    topSetReps: amrapSet?.targetReps ?? 0,
    assistance: createAssistanceTemplate(profile.lift, false),
    cooldownDone: false,
    cooldownNotes: '',
    notes: '',
  }
}

export function toggleDraftSet(
  draft: SessionDraft,
  category: SetCategory,
  setId: string,
): SessionDraft {
  let nextTopSetReps = draft.topSetReps

  const updateList = (sets: CompletedSetEntry[]): CompletedSetEntry[] =>
    sets.map((set) => {
      if (set.setId !== setId) {
        return set
      }
      const nextCompleted = !set.completed
      const nextReps = nextCompleted
        ? set.isAmrap
          ? Math.max(1, draft.topSetReps || set.targetReps)
          : Math.max(1, set.completedReps || set.targetReps)
        : set.completedReps
      if (set.isAmrap && nextCompleted) {
        nextTopSetReps = nextReps
      }
      return {
        ...set,
        completed: nextCompleted,
        completedReps: nextReps,
      }
    })

  if (category === 'warmup') {
    return { ...draft, warmupSets: updateList(draft.warmupSets) }
  }
  if (category === 'main') {
    return {
      ...draft,
      topSetReps: nextTopSetReps,
      mainSets: updateList(draft.mainSets),
    }
  }
  return { ...draft, fslSets: updateList(draft.fslSets) }
}

export function updateDraftAmrapReps(
  draft: SessionDraft,
  reps: number,
): SessionDraft {
  const safeReps = Number.isFinite(reps) ? Math.max(0, Math.round(reps)) : 0
  const mainSets = draft.mainSets.map((set) => {
    if (!set.isAmrap) {
      return set
    }
    return {
      ...set,
      completedReps: safeReps,
      completed: safeReps > 0 ? true : set.completed,
    }
  })

  return {
    ...draft,
    topSetReps: safeReps,
    mainSets,
  }
}

export function toggleAssistanceSet(
  draft: SessionDraft,
  exerciseId: string,
  setNumber: number,
): SessionDraft {
  return {
    ...draft,
    assistance: draft.assistance.map((exercise) => {
      if (exercise.id !== exerciseId) {
        return exercise
      }
      return {
        ...exercise,
        sets: exercise.sets.map((setLog) => {
          if (setLog.setNumber !== setNumber) {
            return setLog
          }
          const nextCompleted = !setLog.completed
          if (exercise.mode === 'isometric') {
            return {
              ...setLog,
              completed: nextCompleted,
              durationSec: nextCompleted
                ? setLog.durationSec && setLog.durationSec > 0
                  ? setLog.durationSec
                  : exercise.targetRepsOrSec
                : setLog.durationSec,
            }
          }
          return {
            ...setLog,
            completed: nextCompleted,
            reps: nextCompleted
              ? setLog.reps && setLog.reps > 0
                ? setLog.reps
                : exercise.targetRepsOrSec
              : setLog.reps,
          }
        }),
      }
    }),
  }
}

export function updateAssistanceSetValue(
  draft: SessionDraft,
  exerciseId: string,
  setNumber: number,
  value: number,
): SessionDraft {
  const safeValue = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
  return {
    ...draft,
    assistance: draft.assistance.map((exercise) => {
      if (exercise.id !== exerciseId) {
        return exercise
      }
      return {
        ...exercise,
        sets: exercise.sets.map((setLog) => {
          if (setLog.setNumber !== setNumber) {
            return setLog
          }
          if (exercise.mode === 'isometric') {
            return {
              ...setLog,
              durationSec: safeValue,
              completed: safeValue > 0 ? true : setLog.completed,
            }
          }
          return {
            ...setLog,
            reps: safeValue,
            completed: safeValue > 0 ? true : setLog.completed,
          }
        }),
      }
    }),
  }
}

export function buildDraftPreview(draft: SessionDraft): SessionDraftPreview {
  const amrapSet = findAmrapSet(draft.mainSets)
  const effectiveReps =
    draft.week !== 4 && amrapSet?.completed
      ? Math.max(draft.topSetReps, amrapSet.completedReps)
      : amrapSet?.completed
        ? amrapSet.completedReps
        : 0

  const estimated1RmKg =
    amrapSet && amrapSet.weightKg > 0 && effectiveReps > 0
      ? estimateEpley1Rm(amrapSet.weightKg, effectiveReps)
      : 0

  const xpEarned = calculateSessionXp({
    week: draft.week,
    warmupSets: draft.warmupSets,
    mainSets: draft.mainSets,
    fslSets: draft.fslSets,
    topSetReps: draft.week === 4 ? 0 : effectiveReps,
    assistance: draft.assistance,
    cooldownDone: draft.cooldownDone,
  })

  const allSets = [...draft.warmupSets, ...draft.mainSets, ...draft.fslSets]
  const completedSetsCount = allSets.filter((set) => set.completed).length

  return {
    estimated1RmKg,
    xpEarned,
    completedSetsCount,
    totalSetsCount: allSets.length,
  }
}

export function buildWorkoutSessionFromDraft(
  draft: SessionDraft,
  options: {
    id?: string
    createdAt?: string
    durationSec?: number
    blockDurationsSec?: BlockDurationsSec
  } = {},
): WorkoutSession {
  const createdAt = options.createdAt ?? new Date().toISOString()
  const safeLiftSlug = draft.lift
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const id =
    options.id ??
    `session-${safeLiftSlug}-c${draft.cycle}-w${draft.week}-${Date.now()}`

  const preview = buildDraftPreview(draft)
  const amrapSet = findAmrapSet(draft.mainSets)
  const topSetReps =
    draft.week === 4
      ? amrapSet?.completed
        ? amrapSet.completedReps
        : 0
      : amrapSet?.completed
        ? Math.max(draft.topSetReps, amrapSet.completedReps)
        : 0

  return {
    id,
    date: draft.date,
    lift: draft.lift,
    cycle: draft.cycle,
    week: draft.week,
    rm_kg: draft.rm_kg,
    tm_kg: draft.tm_kg,
    warmupSets: draft.warmupSets.map((set) => ({ ...set })),
    mainSets: draft.mainSets.map((set) => ({ ...set })),
    fslSets: draft.fslSets.map((set) => ({ ...set })),
    topSetReps,
    estimated1RmKg: preview.estimated1RmKg,
    assistance: draft.assistance.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((setLog) => ({ ...setLog })),
    })),
    cooldownDone: draft.cooldownDone,
    cooldownNotes: draft.cooldownNotes.trim() || undefined,
    notes: draft.notes.trim() || undefined,
    durationSec: options.durationSec,
    blockDurationsSec: options.blockDurationsSec,
    xpEarned: preview.xpEarned,
    createdAt,
  }
}
