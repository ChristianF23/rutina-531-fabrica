import {
  buildSessionPrescription,
  calculateSessionXp,
  estimateEpley1Rm,
} from '../domain/rules'
import type {
  AppPreferences,
  AssistanceExerciseLog,
  CompletedSetEntry,
  CycleGoal,
  EquipmentInventory,
  GamificationProfile,
  LiftName,
  LiftProfile,
  PrescribedSet,
  WorkoutSession,
} from '../domain/types'

export const DEFAULT_GAMIFICATION_ID = 'default'
export const DEFAULT_EQUIPMENT_ID = 'default'
export const DEFAULT_PREFERENCES_ID = 'default'
export const DEFAULT_CYCLE_GOAL_ID = 'cycle-1'
export const DEFAULT_SEED_TIMESTAMP = '2026-12-08T09:00:00.000Z'

const DEFAULT_INCREMENT_KG = 0.5

function cloneAssistanceExercise(
  exercise: AssistanceExerciseLog,
): AssistanceExerciseLog {
  return {
    ...exercise,
    sets: exercise.sets.map((setLog) => ({ ...setLog })),
  }
}

function toCompletedSets(
  prescribed: PrescribedSet[],
  amrapReps?: number,
): CompletedSetEntry[] {
  return prescribed.map((set) => ({
    setId: set.id,
    category: set.category,
    setNumber: set.setNumber,
    percentage: set.percentage,
    weightKg: set.targetWeightKg,
    targetReps: set.targetReps,
    completedReps:
      set.isAmrap && amrapReps !== undefined ? amrapReps : set.targetReps,
    completed: true,
    isAmrap: set.isAmrap,
  }))
}

export const ASSISTANCE_TEMPLATES_BY_LIFT: Record<
  LiftName,
  readonly AssistanceExerciseLog[]
> = {
  Deadlift: [
    {
      id: 'deadlift-rdl',
      name: 'Peso muerto rumano con mancuernas',
      mode: 'reps',
      isBodyweight: false,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 10,
      targetWeightKg: 10,
      sets: [
        { setNumber: 1, completed: true, reps: 10, weightKg: 10 },
        { setNumber: 2, completed: true, reps: 10, weightKg: 10 },
        { setNumber: 3, completed: true, reps: 10, weightKg: 10 },
      ],
      notes: 'Bajada controlada en 3 segundos.',
    },
    {
      id: 'deadlift-glute-bridge',
      name: 'Puente de glúteo',
      mode: 'reps',
      isBodyweight: true,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 15,
      sets: [
        { setNumber: 1, completed: true, reps: 15 },
        { setNumber: 2, completed: true, reps: 15 },
        { setNumber: 3, completed: true, reps: 15 },
      ],
    },
    {
      id: 'deadlift-front-plank',
      name: 'Plancha frontal',
      mode: 'isometric',
      isBodyweight: true,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 45,
      sets: [
        { setNumber: 1, completed: true, durationSec: 45 },
        { setNumber: 2, completed: true, durationSec: 45 },
        { setNumber: 3, completed: true, durationSec: 45 },
      ],
    },
    {
      id: 'deadlift-band-curl',
      name: 'Curl femoral con banda',
      mode: 'reps',
      isBodyweight: false,
      isOptional: true,
      targetSets: 2,
      targetRepsOrSec: 15,
      sets: [
        { setNumber: 1, completed: true, reps: 15 },
        { setNumber: 2, completed: true, reps: 15 },
      ],
      notes: 'Opcional para volumen extra de isquios.',
    },
  ],
  'Press banca': [
    {
      id: 'bench-db-row',
      name: 'Remo con mancuerna',
      mode: 'reps',
      isBodyweight: false,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 10,
      targetWeightKg: 10,
      sets: [
        { setNumber: 1, completed: true, reps: 10, weightKg: 10 },
        { setNumber: 2, completed: true, reps: 10, weightKg: 10 },
        { setNumber: 3, completed: true, reps: 10, weightKg: 10 },
      ],
    },
    {
      id: 'bench-pushups',
      name: 'Flexiones',
      mode: 'reps',
      isBodyweight: true,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 12,
      sets: [
        { setNumber: 1, completed: true, reps: 12 },
        { setNumber: 2, completed: true, reps: 12 },
        { setNumber: 3, completed: true, reps: 12 },
      ],
    },
    {
      id: 'bench-side-plank',
      name: 'Plancha lateral',
      mode: 'isometric',
      isBodyweight: true,
      isOptional: false,
      targetSets: 2,
      targetRepsOrSec: 35,
      sets: [
        { setNumber: 1, completed: true, durationSec: 35 },
        { setNumber: 2, completed: true, durationSec: 35 },
      ],
      notes: '35 segundos por lado.',
    },
    {
      id: 'bench-face-pull',
      name: 'Face pull con banda',
      mode: 'reps',
      isBodyweight: false,
      isOptional: true,
      targetSets: 2,
      targetRepsOrSec: 15,
      sets: [
        { setNumber: 1, completed: false, reps: 0 },
        { setNumber: 2, completed: false, reps: 0 },
      ],
      notes: 'Opcional de salud escapular.',
    },
  ],
  Sentadilla: [
    {
      id: 'squat-lunges',
      name: 'Zancadas alternas',
      mode: 'reps',
      isBodyweight: true,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 10,
      sets: [
        { setNumber: 1, completed: false, reps: 0 },
        { setNumber: 2, completed: false, reps: 0 },
        { setNumber: 3, completed: false, reps: 0 },
      ],
    },
    {
      id: 'squat-wall-sit',
      name: 'Sentadilla isométrica en pared',
      mode: 'isometric',
      isBodyweight: true,
      isOptional: false,
      targetSets: 2,
      targetRepsOrSec: 45,
      sets: [
        { setNumber: 1, completed: false, durationSec: 0 },
        { setNumber: 2, completed: false, durationSec: 0 },
      ],
    },
    {
      id: 'squat-calf-raise',
      name: 'Elevación de talones',
      mode: 'reps',
      isBodyweight: true,
      isOptional: true,
      targetSets: 2,
      targetRepsOrSec: 15,
      sets: [
        { setNumber: 1, completed: false, reps: 0 },
        { setNumber: 2, completed: false, reps: 0 },
      ],
    },
  ],
  'Press militar': [
    {
      id: 'ohp-band-row',
      name: 'Remo horizontal con banda',
      mode: 'reps',
      isBodyweight: false,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 12,
      sets: [
        { setNumber: 1, completed: false, reps: 0 },
        { setNumber: 2, completed: false, reps: 0 },
        { setNumber: 3, completed: false, reps: 0 },
      ],
    },
    {
      id: 'ohp-lateral-raise',
      name: 'Elevaciones laterales',
      mode: 'reps',
      isBodyweight: false,
      isOptional: false,
      targetSets: 3,
      targetRepsOrSec: 12,
      targetWeightKg: 4,
      sets: [
        { setNumber: 1, completed: false, reps: 0, weightKg: 4 },
        { setNumber: 2, completed: false, reps: 0, weightKg: 4 },
        { setNumber: 3, completed: false, reps: 0, weightKg: 4 },
      ],
    },
    {
      id: 'ohp-dead-bug',
      name: 'Dead bug isométrico',
      mode: 'isometric',
      isBodyweight: true,
      isOptional: false,
      targetSets: 2,
      targetRepsOrSec: 35,
      sets: [
        { setNumber: 1, completed: false, durationSec: 0 },
        { setNumber: 2, completed: false, durationSec: 0 },
      ],
    },
    {
      id: 'ohp-triceps-ext',
      name: 'Extensión de tríceps con banda',
      mode: 'reps',
      isBodyweight: false,
      isOptional: true,
      targetSets: 2,
      targetRepsOrSec: 15,
      sets: [
        { setNumber: 1, completed: false, reps: 0 },
        { setNumber: 2, completed: false, reps: 0 },
      ],
    },
  ],
}

export function createAssistanceTemplate(
  lift: LiftName,
  completedByDefault = false,
): AssistanceExerciseLog[] {
  return ASSISTANCE_TEMPLATES_BY_LIFT[lift].map((exercise) => {
    const cloned = cloneAssistanceExercise(exercise)
    if (!completedByDefault) {
      return {
        ...cloned,
        sets: cloned.sets.map((setLog) => ({
          ...setLog,
          completed: false,
          reps: cloned.mode === 'reps' ? 0 : undefined,
          durationSec: cloned.mode === 'isometric' ? 0 : undefined,
        })),
      }
    }
    return cloned
  })
}

export function createSeedProfiles(
  nowIso: string = DEFAULT_SEED_TIMESTAMP,
): LiftProfile[] {
  return [
    {
      lift: 'Deadlift',
      rm_kg: 20,
      tm_kg: 18,
      incrementKg: DEFAULT_INCREMENT_KG,
      currentCycle: 1,
      currentWeek: 3,
      updatedAt: nowIso,
    },
    {
      lift: 'Press banca',
      rm_kg: 20,
      tm_kg: 18,
      incrementKg: DEFAULT_INCREMENT_KG,
      currentCycle: 1,
      currentWeek: 3,
      updatedAt: nowIso,
    },
    {
      lift: 'Sentadilla',
      rm_kg: 24,
      tm_kg: 21.5,
      incrementKg: DEFAULT_INCREMENT_KG,
      currentCycle: 1,
      currentWeek: 3,
      updatedAt: nowIso,
    },
    {
      lift: 'Press militar',
      rm_kg: 15,
      tm_kg: 13.5,
      incrementKg: DEFAULT_INCREMENT_KG,
      currentCycle: 1,
      currentWeek: 3,
      updatedAt: nowIso,
    },
  ]
}

export function createInitialGamificationProfile(
  nowIso: string = DEFAULT_SEED_TIMESTAMP,
): GamificationProfile {
  return {
    id: DEFAULT_GAMIFICATION_ID,
    totalXp: 0,
    level: 1,
    currentStreak: 0,
    longestStreak: 0,
    sessionsCompleted: 0,
    bestEstimated1RmKg: {},
    unlockedBadges: [],
    updatedAt: nowIso,
  }
}

export function createDefaultEquipmentInventory(
  nowIso: string = DEFAULT_SEED_TIMESTAMP,
): EquipmentInventory {
  return {
    id: DEFAULT_EQUIPMENT_ID,
    barWeightKg: 10,
    platePairs: [
      { weightKg: 10, pairs: 1 },
      { weightKg: 5, pairs: 2 },
      { weightKg: 2.5, pairs: 2 },
      { weightKg: 1.25, pairs: 2 },
    ],
    hasDumbbells: true,
    hasBands: true,
    hasBench: true,
    hasRack: false,
    hasPullupBar: false,
    updatedAt: nowIso,
  }
}

export function createDefaultCycleGoal(
  nowIso: string = DEFAULT_SEED_TIMESTAMP,
  cycle = 1,
): CycleGoal {
  return {
    id: cycle === 1 ? DEFAULT_CYCLE_GOAL_ID : `cycle-${cycle}`,
    cycle,
    targetSessions: 16,
    target1RmByLift: {
      Deadlift: 25,
      'Press banca': 25,
      Sentadilla: 30,
      'Press militar': 18,
    },
    rewardTitle: 'Completar el primer ciclo 5/3/1 (16 sesiones)',
    rewardNotes: 'Celebrar el cierre del ciclo con equipo o premio personal.',
    updatedAt: nowIso,
  }
}

export function createDefaultPreferences(
  nowIso: string = DEFAULT_SEED_TIMESTAMP,
): AppPreferences {
  return {
    id: DEFAULT_PREFERENCES_ID,
    theme: 'vader',
    defaultRestSec: 90,
    soundEnabled: true,
    vibrationEnabled: true,
    updatedAt: nowIso,
  }
}

export function createSampleSessions(
  nowIso: string = DEFAULT_SEED_TIMESTAMP,
): WorkoutSession[] {
  const week3Prescription = buildSessionPrescription(18, 3, {
    incrementKg: DEFAULT_INCREMENT_KG,
  })
  const topSetWeightKg =
    week3Prescription.main[week3Prescription.main.length - 1]?.targetWeightKg ??
    17

  const deadliftTopReps = 8
  const deadliftBase: WorkoutSession = {
    id: 'seed-deadlift-c1-w3',
    date: '2026-12-06',
    lift: 'Deadlift',
    cycle: 1,
    week: 3,
    rm_kg: 20,
    tm_kg: 18,
    warmupSets: toCompletedSets(week3Prescription.warmup),
    mainSets: toCompletedSets(week3Prescription.main, deadliftTopReps),
    fslSets: toCompletedSets(week3Prescription.fsl),
    topSetReps: deadliftTopReps,
    estimated1RmKg: estimateEpley1Rm(topSetWeightKg, deadliftTopReps),
    assistance: ASSISTANCE_TEMPLATES_BY_LIFT.Deadlift.map(
      cloneAssistanceExercise,
    ),
    cooldownDone: true,
    cooldownNotes:
      'Movilidad de cadera, estiramiento de isquios y respiración diafragmática (5 min).',
    notes:
      'Peso ligero y técnica muy sólida; 8 reps limpias en el AMRAP (1+), conviene evaluar subida de TM para el ciclo 2.',
    xpEarned: 0,
    createdAt: '2026-12-06T18:30:00.000Z',
  }
  deadliftBase.xpEarned = calculateSessionXp(deadliftBase)

  const benchTopReps = 7
  const benchBase: WorkoutSession = {
    id: 'seed-press-banca-c1-w3',
    date: '2026-12-08',
    lift: 'Press banca',
    cycle: 1,
    week: 3,
    rm_kg: 20,
    tm_kg: 18,
    warmupSets: toCompletedSets(week3Prescription.warmup),
    mainSets: toCompletedSets(week3Prescription.main, benchTopReps),
    fslSets: toCompletedSets(week3Prescription.fsl),
    topSetReps: benchTopReps,
    estimated1RmKg: estimateEpley1Rm(topSetWeightKg, benchTopReps),
    assistance: ASSISTANCE_TEMPLATES_BY_LIFT['Press banca'].map(
      cloneAssistanceExercise,
    ),
    cooldownDone: true,
    cooldownNotes:
      'Estiramiento pectoral en marco de puerta y movilidad escapular (5 min).',
    notes:
      'Peso ligero con pausa cómoda en pecho; 7 reps en el AMRAP de semana 3, margen claro para ajustar TM.',
    xpEarned: 0,
    createdAt: nowIso,
  }
  benchBase.xpEarned = calculateSessionXp(benchBase)

  return [deadliftBase, benchBase]
}
