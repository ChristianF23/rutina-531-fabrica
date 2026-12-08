import {
  estimateEpley1Rm,
  roundToIncrement,
  shouldSuggestTmRecalibration,
  TM_RECALIBRATION_MIN_REPS,
} from './rules'
import {
  LIFT_NAMES,
  type CycleGoal,
  type EquipmentInventory,
  type GamificationProfile,
  type LiftName,
  type LiftProfile,
  type WeekNumber,
  type WorkoutSession,
} from './types'

export type CoachTmAction =
  | 'increase_aggressive'
  | 'increase_standard'
  | 'maintain'
  | 'deload_or_reduce'

export interface CoachTmAdvice {
  lift: LiftName
  action: CoachTmAction
  title: string
  rationale: string
  currentTmKg: number
  suggestedDeltaKg: number
  suggestedNextTmKg: number
  recentAmrapSummary: string
}

export type AssistanceCategory = 'push' | 'pull' | 'legs_core'

export interface CoachExerciseSuggestion {
  id: string
  name: string
  category: AssistanceCategory
  equipmentLabel: string
  prescription: string
  reason: string
}

export interface CycleGoalLiftTargetProgress {
  lift: LiftName
  currentBest1RmKg: number
  target1RmKg: number
  reached: boolean
  progressPercent: number
}

export interface CycleGoalProgress {
  cycle: number
  completedSessions: number
  targetSessions: number
  sessionProgressPercent: number
  isCycleComplete: boolean
  liftTargets: CycleGoalLiftTargetProgress[]
  rewardTitle: string
  rewardNotes?: string
}

type EquipmentRequirement =
  | 'bodyweight'
  | 'barbell'
  | 'dumbbells'
  | 'bands'
  | 'bench'
  | 'rack'
  | 'pullupBar'

interface AssistanceCatalogEntry {
  id: string
  name: string
  category: AssistanceCategory
  required: readonly EquipmentRequirement[]
  equipmentLabel: string
  prescription: string
  preferredLifts: readonly LiftName[]
  reason: string
}

const DEFAULT_AMRAP_TARGET_BY_WEEK: Record<WeekNumber, number> = {
  1: 5,
  2: 3,
  3: 1,
  4: 5,
}

const DEFAULT_TOP_PERCENTAGE_BY_WEEK: Record<WeekNumber, number> = {
  1: 0.85,
  2: 0.9,
  3: 0.95,
  4: 0.6,
}

const ASSISTANCE_CATEGORIES: readonly AssistanceCategory[] = [
  'push',
  'pull',
  'legs_core',
]

const ASSISTANCE_CATALOG: readonly AssistanceCatalogEntry[] = [
  // Push
  {
    id: 'push-db-incline-press',
    name: 'Press inclinado con mancuernas',
    category: 'push',
    required: ['dumbbells', 'bench'],
    equipmentLabel: 'Mancuernas + Banco',
    prescription: '3–4 × 10–12 reps',
    preferredLifts: ['Press banca', 'Press militar'],
    reason: 'Refuerza la estabilidad escapular y la fuerza de empuje superior.',
  },
  {
    id: 'push-db-ohp',
    name: 'Press militar con mancuernas',
    category: 'push',
    required: ['dumbbells'],
    equipmentLabel: 'Mancuernas',
    prescription: '3 × 10–12 reps',
    preferredLifts: ['Press militar', 'Deadlift'],
    reason: 'Construye volumen de hombros y tríceps sin sobrecargar la espalda baja.',
  },
  {
    id: 'push-bench-dips',
    name: 'Fondos en banco',
    category: 'push',
    required: ['bench'],
    equipmentLabel: 'Banco',
    prescription: '3 × 12–15 reps',
    preferredLifts: ['Press banca', 'Sentadilla'],
    reason: 'Añade volumen directo de tríceps para mejorar el bloqueo del press.',
  },
  {
    id: 'push-band-triceps',
    name: 'Extensiones de tríceps con banda',
    category: 'push',
    required: ['bands'],
    equipmentLabel: 'Bandas elásticas',
    prescription: '3–4 × 15–20 reps',
    preferredLifts: ['Press banca', 'Press militar'],
    reason: 'Trabajo articular amigable para codos con foco en el bloqueo final.',
  },
  {
    id: 'push-barbell-floor-press',
    name: 'Floor press con barra',
    category: 'push',
    required: ['barbell'],
    equipmentLabel: 'Barra',
    prescription: '3 × 8–10 reps',
    preferredLifts: ['Press banca', 'Deadlift'],
    reason: 'Desarrolla potencia de tríceps y control en el rango medio del empuje.',
  },
  {
    id: 'push-pike-pushups',
    name: 'Flexiones en pica',
    category: 'push',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '3 × 8–12 reps',
    preferredLifts: ['Press militar', 'Deadlift'],
    reason: 'Alternativa sin equipo para fortalecer deltoides y empuje vertical.',
  },
  {
    id: 'push-pushups',
    name: 'Flexiones estrictas',
    category: 'push',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '4 × 10–15 reps',
    preferredLifts: ['Press banca', 'Sentadilla', 'Deadlift', 'Press militar'],
    reason: 'Clásico de asistencia 5/3/1 para acumular volumen de empuje seguro.',
  },

  // Pull
  {
    id: 'pull-pullups',
    name: 'Dominadas estrictas',
    category: 'pull',
    required: ['pullupBar'],
    equipmentLabel: 'Barra de dominadas',
    prescription: '4 × 5–10 reps',
    preferredLifts: ['Press militar', 'Press banca', 'Deadlift', 'Sentadilla'],
    reason: 'Equilibra el empuje vertical y fortalece dorsales para todos los básicos.',
  },
  {
    id: 'pull-db-bench-row',
    name: 'Remo con mancuerna apoyado en banco',
    category: 'pull',
    required: ['dumbbells', 'bench'],
    equipmentLabel: 'Mancuernas + Banco',
    prescription: '3–4 × 10–12 reps por lado',
    preferredLifts: ['Press banca', 'Deadlift'],
    reason: 'Fortalece espalda alta y dorsales descargando la zona lumbar.',
  },
  {
    id: 'pull-db-row',
    name: 'Remo inclinado con mancuernas',
    category: 'pull',
    required: ['dumbbells'],
    equipmentLabel: 'Mancuernas',
    prescription: '3–4 × 10–12 reps',
    preferredLifts: ['Press banca', 'Press militar', 'Sentadilla'],
    reason: 'Desarrolla grosor de espalda y control postural bajo carga.',
  },
  {
    id: 'pull-band-pullaparts',
    name: 'Band pull-aparts',
    category: 'pull',
    required: ['bands'],
    equipmentLabel: 'Bandas elásticas',
    prescription: '4 × 15–20 reps',
    preferredLifts: ['Press banca', 'Press militar'],
    reason: 'Protege la salud del hombro y mejora la retracción escapular.',
  },
  {
    id: 'pull-inverted-row',
    name: 'Remo invertido en rack',
    category: 'pull',
    required: ['rack', 'barbell'],
    equipmentLabel: 'Rack + Barra',
    prescription: '3–4 × 10–12 reps',
    preferredLifts: ['Press banca', 'Sentadilla'],
    reason: 'Tracción horizontal escalable que refuerza espalda media y agarre.',
  },
  {
    id: 'pull-barbell-row',
    name: 'Remo con barra',
    category: 'pull',
    required: ['barbell'],
    equipmentLabel: 'Barra',
    prescription: '3 × 8–10 reps',
    preferredLifts: ['Deadlift', 'Sentadilla', 'Press banca'],
    reason: 'Construye fuerza de tracción pesada transferible al peso muerto y banca.',
  },
  {
    id: 'pull-prone-yt',
    name: 'Elevaciones Y-T en pronación',
    category: 'pull',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '3 × 12–15 reps',
    preferredLifts: ['Press banca', 'Press militar'],
    reason: 'Activa trapecio medio e inferior sin necesidad de equipo adicional.',
  },
  {
    id: 'pull-superman-hold',
    name: 'Superman escapular controlado',
    category: 'pull',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '3 × 12 reps (pausa 2 s)',
    preferredLifts: ['Deadlift', 'Sentadilla', 'Press banca', 'Press militar'],
    reason: 'Mantiene la cadena posterior y retractores escapulares activos sin equipo.',
  },

  // Legs / Core
  {
    id: 'legs-bulgarian-split-db',
    name: 'Sentadilla búlgara con mancuernas',
    category: 'legs_core',
    required: ['dumbbells', 'bench'],
    equipmentLabel: 'Mancuernas + Banco',
    prescription: '3 × 8–10 reps por pierna',
    preferredLifts: ['Sentadilla', 'Deadlift'],
    reason: 'Corrige asimetrías de pierna y añade hipertrofia unilateral de cuádriceps.',
  },
  {
    id: 'legs-goblet-squat',
    name: 'Sentadilla goblet con mancuerna',
    category: 'legs_core',
    required: ['dumbbells'],
    equipmentLabel: 'Mancuernas',
    prescription: '3 × 10–12 reps',
    preferredLifts: ['Sentadilla', 'Press militar'],
    reason: 'Refuerza la profundidad de sentadilla y la postura del torso.',
  },
  {
    id: 'legs-hanging-knee-raise',
    name: 'Elevaciones de rodillas colgado',
    category: 'legs_core',
    required: ['pullupBar'],
    equipmentLabel: 'Barra de dominadas',
    prescription: '3–4 × 10–15 reps',
    preferredLifts: ['Deadlift', 'Sentadilla', 'Press militar'],
    reason: 'Fortalece el core anterior y el agarre para sostener cargas pesadas.',
  },
  {
    id: 'legs-barbell-rdl',
    name: 'Peso muerto rumano con barra',
    category: 'legs_core',
    required: ['barbell'],
    equipmentLabel: 'Barra',
    prescription: '3 × 8–10 reps',
    preferredLifts: ['Sentadilla', 'Deadlift'],
    reason: 'Potencia isquiotibiales y glúteos para mejorar la salida del suelo.',
  },
  {
    id: 'legs-band-good-morning',
    name: 'Buenos días con banda',
    category: 'legs_core',
    required: ['bands'],
    equipmentLabel: 'Bandas elásticas',
    prescription: '3 × 15–20 reps',
    preferredLifts: ['Deadlift', 'Sentadilla'],
    reason: 'Refuerza la bisagra de cadera con bajo impacto articular.',
  },
  {
    id: 'legs-split-squat-bw',
    name: 'Zancadas controladas',
    category: 'legs_core',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '3 × 10–12 reps por pierna',
    preferredLifts: ['Sentadilla', 'Deadlift'],
    reason: 'Trabajo unilateral de piernas y estabilidad de cadera sin equipo.',
  },
  {
    id: 'legs-plank',
    name: 'Plancha abdominal estricta',
    category: 'legs_core',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '3 × 40–60 s',
    preferredLifts: ['Press banca', 'Press militar', 'Deadlift', 'Sentadilla'],
    reason: 'Mejora el bracing intraabdominal necesario en los 4 levantamientos 5/3/1.',
  },
  {
    id: 'legs-dead-bug',
    name: 'Dead bug controlado',
    category: 'legs_core',
    required: ['bodyweight'],
    equipmentLabel: 'Peso corporal',
    prescription: '3 × 10 reps por lado',
    preferredLifts: ['Deadlift', 'Press militar'],
    reason: 'Estabiliza la columna lumbar con control respiratorio sin fatiga extra.',
  },
]

function normalizeKg(value: number): number {
  const normalized = Number(value.toFixed(4))
  return Object.is(normalized, -0) ? 0 : normalized
}

function isLowerBodyLift(lift: LiftName): boolean {
  return lift === 'Deadlift' || lift === 'Sentadilla'
}

function getStandardIncrementKg(profile: LiftProfile): number {
  const isLower = isLowerBodyLift(profile.lift)
  const rawIncrement = isLower
    ? profile.tm_kg < 30
      ? 2
      : 5
    : profile.tm_kg < 30
      ? 1
      : 2.5

  const rounded = roundToIncrement(rawIncrement, profile.incrementKg)
  if (rounded > 0) {
    return rounded
  }
  return profile.incrementKg > 0 ? profile.incrementKg : rawIncrement
}

function compareSessionOrder(a: WorkoutSession, b: WorkoutSession): number {
  const byDate = a.date.localeCompare(b.date)
  if (byDate !== 0) {
    return byDate
  }
  const byCreated = a.createdAt.localeCompare(b.createdAt)
  if (byCreated !== 0) {
    return byCreated
  }
  return a.id.localeCompare(b.id)
}

export function evaluateLiftTmAdvice(
  profile: LiftProfile,
  sessions: WorkoutSession[],
): CoachTmAdvice {
  const currentTmKg = normalizeKg(profile.tm_kg)
  const standardIncrementKg = getStandardIncrementKg(profile)

  const workingSessions = sessions
    .filter((session) => session.lift === profile.lift && session.week !== 4)
    .sort(compareSessionOrder)

  if (workingSessions.length === 0) {
    return {
      lift: profile.lift,
      action: 'maintain',
      title: 'Sin datos suficientes de AMRAP',
      rationale:
        'Registra al menos una sesión de trabajo (semanas 1–3) para diagnosticar tu Training Max con precisión.',
      currentTmKg,
      suggestedDeltaKg: 0,
      suggestedNextTmKg: currentTmKg,
      recentAmrapSummary: 'Sin sesiones de semanas 1–3 registradas',
    }
  }

  const latest = workingSessions[workingSessions.length - 1]
  const amrapSet =
    latest.mainSets.find((set) => set.isAmrap) ??
    latest.mainSets[latest.mainSets.length - 1]
  const targetReps =
    amrapSet?.targetReps ?? DEFAULT_AMRAP_TARGET_BY_WEEK[latest.week]
  const topSetReps = latest.topSetReps
  const topWeightKg =
    amrapSet?.weightKg ??
    roundToIncrement(
      latest.tm_kg * DEFAULT_TOP_PERCENTAGE_BY_WEEK[latest.week],
      profile.incrementKg,
    )

  const recentAmrapSummary = `Semana ${latest.week} (${latest.date}): ${topSetReps} reps con ${topWeightKg} kg (objetivo ${targetReps}+)`
  const threshold = TM_RECALIBRATION_MIN_REPS[latest.week]

  if (topSetReps < targetReps) {
    const rawReduced = roundToIncrement(currentTmKg * 0.9, profile.incrementKg)
    const reducedCandidate =
      rawReduced < currentTmKg
        ? rawReduced
        : roundToIncrement(currentTmKg - standardIncrementKg, profile.incrementKg)
    const suggestedNextTmKg = normalizeKg(Math.max(0, reducedCandidate))
    const suggestedDeltaKg = normalizeKg(suggestedNextTmKg - currentTmKg)

    return {
      lift: profile.lift,
      action: 'deload_or_reduce',
      title: 'Reducir TM (~10%) o descargar',
      rationale: `No alcanzaste el mínimo de ${targetReps} reps en semana ${latest.week} (${topSetReps} reps). Siguiendo el principio de reinicio 5/3/1 de Wendler, baja el TM alrededor de un 10% para recuperar velocidad de barra y margen técnico.`,
      currentTmKg,
      suggestedDeltaKg,
      suggestedNextTmKg,
      recentAmrapSummary,
    }
  }

  if (threshold !== null && topSetReps >= threshold + 3) {
    const doubleStepTm = roundToIncrement(
      currentTmKg + standardIncrementKg * 2,
      profile.incrementKg,
    )
    const estimated1RmKg = estimateEpley1Rm(topWeightKg, topSetReps)
    const epleyTm =
      estimated1RmKg > 0
        ? roundToIncrement(estimated1RmKg * 0.9, profile.incrementKg)
        : doubleStepTm
    const maxReasonableTm = roundToIncrement(
      currentTmKg * 1.25,
      profile.incrementKg,
    )
    const cappedEpleyTm =
      maxReasonableTm > doubleStepTm
        ? Math.min(epleyTm, maxReasonableTm)
        : doubleStepTm
    const suggestedNextTmKg = normalizeKg(Math.max(doubleStepTm, cappedEpleyTm))
    const suggestedDeltaKg = normalizeKg(suggestedNextTmKg - currentTmKg)

    return {
      lift: profile.lift,
      action: 'increase_aggressive',
      title: 'Margen amplio: subir TM o recalibrar',
      rationale: `Lograste ${topSetReps} reps en semana ${latest.week} (muy por encima del umbral de ${threshold} reps; 1RM Epley estimado ${estimated1RmKg} kg). Puedes aplicar un salto de 2× incremento estándar o recalibrar al 90% de tu 1RM estimado.`,
      currentTmKg,
      suggestedDeltaKg,
      suggestedNextTmKg,
      recentAmrapSummary,
    }
  }

  if (shouldSuggestTmRecalibration(latest.week, topSetReps)) {
    const suggestedNextTmKg = normalizeKg(
      roundToIncrement(currentTmKg + standardIncrementKg, profile.incrementKg),
    )
    const suggestedDeltaKg = normalizeKg(suggestedNextTmKg - currentTmKg)

    return {
      lift: profile.lift,
      action: 'increase_standard',
      title: 'Subida estándar al cerrar el ciclo',
      rationale: `Superaste el umbral de ${threshold} reps en semana ${latest.week} (${topSetReps} reps). Tienes margen sólido para subir +${suggestedDeltaKg} kg al cerrar este ciclo.`,
      currentTmKg,
      suggestedDeltaKg,
      suggestedNextTmKg,
      recentAmrapSummary,
    }
  }

  return {
    lift: profile.lift,
    action: 'maintain',
    title: 'Mantener TM durante el ciclo',
    rationale: `Cumpliste el objetivo mínimo de ${targetReps} reps en semana ${latest.week} (${topSetReps} reps) con margen controlado. Mantén el TM actual durante el ciclo y aplica la progresión estándar (+${standardIncrementKg} kg) al finalizar semana 4.`,
    currentTmKg,
    suggestedDeltaKg: 0,
    suggestedNextTmKg: currentTmKg,
    recentAmrapSummary,
  }
}

function hasRequirement(
  requirement: EquipmentRequirement,
  equipment: EquipmentInventory,
): boolean {
  switch (requirement) {
    case 'bodyweight':
      return true
    case 'barbell':
      return equipment.barWeightKg > 0
    case 'dumbbells':
      return equipment.hasDumbbells
    case 'bands':
      return equipment.hasBands
    case 'bench':
      return equipment.hasBench
    case 'rack':
      return equipment.hasRack
    case 'pullupBar':
      return equipment.hasPullupBar
  }
}

function isExerciseCompatible(
  entry: AssistanceCatalogEntry,
  equipment: EquipmentInventory,
): boolean {
  return entry.required.every((req) => hasRequirement(req, equipment))
}

function scoreCatalogEntry(
  entry: AssistanceCatalogEntry,
  lift: LiftName,
): number {
  let score = 0
  if (entry.preferredLifts.includes(lift)) {
    score += 10
  }
  const usesAccessory = entry.required.some(
    (req) => req !== 'bodyweight' && req !== 'barbell',
  )
  if (usesAccessory) {
    score += 4
  } else if (entry.required.includes('barbell')) {
    score += 2
  }
  return score
}

export function recommendAssistanceByEquipment(
  lift: LiftName,
  equipment: EquipmentInventory,
): CoachExerciseSuggestion[] {
  const suggestions: CoachExerciseSuggestion[] = []

  for (const category of ASSISTANCE_CATEGORIES) {
    const compatible = ASSISTANCE_CATALOG.filter(
      (entry) =>
        entry.category === category && isExerciseCompatible(entry, equipment),
    )

    const ranked = compatible
      .map((entry, index) => ({
        entry,
        index,
        score: scoreCatalogEntry(entry, lift),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score
        }
        return a.index - b.index
      })
      .slice(0, 2)

    for (const item of ranked) {
      suggestions.push({
        id: item.entry.id,
        name: item.entry.name,
        category: item.entry.category,
        equipmentLabel: item.entry.equipmentLabel,
        prescription: item.entry.prescription,
        reason: item.entry.reason,
      })
    }
  }

  return suggestions
}

export function evaluateCycleGoalProgress(
  goal: CycleGoal,
  sessions: WorkoutSession[],
  gamification: GamificationProfile | null,
): CycleGoalProgress {
  const completedSessions = sessions.filter(
    (session) => session.cycle === goal.cycle,
  ).length
  const targetSessions =
    Number.isFinite(goal.targetSessions) && goal.targetSessions > 0
      ? Math.floor(goal.targetSessions)
      : 1

  const isCycleComplete = completedSessions >= targetSessions
  const sessionProgressPercent = isCycleComplete
    ? 100
    : Math.min(100, Math.max(0, Math.floor((completedSessions / targetSessions) * 100)))

  const bestFromSessions = new Map<LiftName, number>()
  for (const session of sessions) {
    if (!Number.isFinite(session.estimated1RmKg) || session.estimated1RmKg <= 0) {
      continue
    }
    const prev = bestFromSessions.get(session.lift) ?? 0
    if (session.estimated1RmKg > prev) {
      bestFromSessions.set(session.lift, session.estimated1RmKg)
    }
  }

  const liftTargets: CycleGoalLiftTargetProgress[] = []
  for (const lift of LIFT_NAMES) {
    const rawTarget = goal.target1RmByLift[lift]
    if (rawTarget === undefined || !Number.isFinite(rawTarget) || rawTarget <= 0) {
      continue
    }

    const fromGamification = gamification?.bestEstimated1RmKg?.[lift]
    const safeGamificationBest =
      fromGamification !== undefined &&
      Number.isFinite(fromGamification) &&
      fromGamification > 0
        ? fromGamification
        : 0
    const safeSessionBest = bestFromSessions.get(lift) ?? 0
    const currentBest1RmKg =
      Math.round(Math.max(safeGamificationBest, safeSessionBest) * 100) / 100
    const target1RmKg = Math.round(rawTarget * 100) / 100
    const reached = currentBest1RmKg >= target1RmKg
    const progressPercent = reached
      ? 100
      : Math.min(100, Math.max(0, Math.floor((currentBest1RmKg / target1RmKg) * 100)))

    liftTargets.push({
      lift,
      currentBest1RmKg,
      target1RmKg,
      reached,
      progressPercent,
    })
  }

  return {
    cycle: goal.cycle,
    completedSessions,
    targetSessions,
    sessionProgressPercent,
    isCycleComplete,
    liftTargets,
    rewardTitle: goal.rewardTitle,
    rewardNotes: goal.rewardNotes,
  }
}
