import type {
  AssistanceExerciseLog,
  Badge,
  BadgeId,
  EquipmentInventory,
  PlateLoadoutResult,
  PlatePair,
  PrescribedSet,
  RecalibrationResult,
  WeekNumber,
  WorkoutSession,
} from './types'

export interface SessionPrescriptionOptions {
  incrementKg?: number
  fslSetsCount?: number
  fslReps?: number
  includeFslOnDeload?: boolean
}

export interface SessionPrescription {
  warmup: PrescribedSet[]
  main: PrescribedSet[]
  fsl: PrescribedSet[]
}

export type SessionXpInput = Pick<
  WorkoutSession,
  'week' | 'warmupSets' | 'mainSets' | 'fslSets' | 'topSetReps' | 'assistance' | 'cooldownDone'
>

export interface EvaluateBadgesInput {
  sessions: WorkoutSession[]
  currentStreak: number
  existingBadges?: Badge[]
  nowIso?: string
}

export const XP_PER_LEVEL = 250

export const TM_RECALIBRATION_MIN_REPS: Record<WeekNumber, number | null> = {
  1: 10,
  2: 8,
  3: 6,
  4: null,
}

export const BADGE_CATALOG: Record<BadgeId, Omit<Badge, 'unlockedAt'>> = {
  first_session: {
    id: 'first_session',
    name: 'Primera sesión',
    description: 'Registraste tu primera sesión 5/3/1.',
  },
  amrap_crusher: {
    id: 'amrap_crusher',
    name: 'Rompe AMRAP',
    description: 'Superaste el umbral de repeticiones en la serie AMRAP que sugiere subir el TM.',
  },
  full_fsl: {
    id: 'full_fsl',
    name: 'FSL completo',
    description: 'Completaste todas las series de First Set Last (FSL) en una sesión.',
  },
  assistance_hero: {
    id: 'assistance_hero',
    name: 'Asistencia al 100%',
    description: 'Completaste el 100% de la asistencia requerida en una sesión.',
  },
  streak_3: {
    id: 'streak_3',
    name: 'Racha de 3',
    description: 'Alcanzaste una racha de 3 sesiones consecutivas.',
  },
  streak_7: {
    id: 'streak_7',
    name: 'Racha de 7',
    description: 'Alcanzaste una racha de 7 sesiones consecutivas.',
  },
  deload_master: {
    id: 'deload_master',
    name: 'Maestro del deload',
    description: 'Completaste todas las series principales de una semana 4 de descarga.',
  },
  cycle_complete: {
    id: 'cycle_complete',
    name: 'Ciclo completo',
    description: 'Completaste las 4 semanas (1–4) dentro de un mismo ciclo 5/3/1.',
  },
}

const BADGE_ORDER: readonly BadgeId[] = [
  'first_session',
  'amrap_crusher',
  'full_fsl',
  'assistance_hero',
  'streak_3',
  'streak_7',
  'deload_master',
  'cycle_complete',
]

const WARMUP_SCHEME: ReadonlyArray<{ percentage: number; targetReps: number }> = [
  { percentage: 0.4, targetReps: 5 },
  { percentage: 0.5, targetReps: 5 },
  { percentage: 0.6, targetReps: 3 },
]

const MAIN_SCHEME_BY_WEEK: Record<
  WeekNumber,
  ReadonlyArray<{ percentage: number; targetReps: number; isAmrap: boolean }>
> = {
  1: [
    { percentage: 0.65, targetReps: 5, isAmrap: false },
    { percentage: 0.75, targetReps: 5, isAmrap: false },
    { percentage: 0.85, targetReps: 5, isAmrap: true },
  ],
  2: [
    { percentage: 0.7, targetReps: 3, isAmrap: false },
    { percentage: 0.8, targetReps: 3, isAmrap: false },
    { percentage: 0.9, targetReps: 3, isAmrap: true },
  ],
  3: [
    { percentage: 0.75, targetReps: 5, isAmrap: false },
    { percentage: 0.85, targetReps: 3, isAmrap: false },
    { percentage: 0.95, targetReps: 1, isAmrap: true },
  ],
  4: [
    { percentage: 0.4, targetReps: 5, isAmrap: false },
    { percentage: 0.5, targetReps: 5, isAmrap: false },
    { percentage: 0.6, targetReps: 5, isAmrap: false },
  ],
}

export function roundToIncrement(value: number, increment = 2.5): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  if (!Number.isFinite(increment) || increment <= 0) {
    return Object.is(value, -0) ? 0 : value
  }
  const rounded = Math.round(value / increment) * increment
  const normalized = Number(rounded.toFixed(4))
  return Object.is(normalized, -0) ? 0 : normalized
}

export function estimateEpley1Rm(weightKg: number, reps: number): number {
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(reps) ||
    weightKg <= 0 ||
    reps <= 0
  ) {
    return 0
  }
  if (reps === 1) {
    return Math.round(weightKg * 100) / 100
  }
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100
}

export function buildSessionPrescription(
  tmKg: number,
  week: WeekNumber,
  options: SessionPrescriptionOptions = {},
): SessionPrescription {
  const safeTm = Number.isFinite(tmKg) && tmKg > 0 ? tmKg : 0
  const incrementKg = options.incrementKg ?? 2.5
  const fslSetsCount = Math.max(0, options.fslSetsCount ?? 5)
  const fslReps = Math.max(1, options.fslReps ?? 5)
  const includeFslOnDeload = options.includeFslOnDeload ?? false

  const warmup: PrescribedSet[] = WARMUP_SCHEME.map((item, index) => ({
    id: `warmup-${index + 1}`,
    category: 'warmup',
    setNumber: index + 1,
    percentage: item.percentage,
    targetWeightKg: roundToIncrement(safeTm * item.percentage, incrementKg),
    targetReps: item.targetReps,
    isAmrap: false,
  }))

  const mainScheme = MAIN_SCHEME_BY_WEEK[week]
  const main: PrescribedSet[] = mainScheme.map((item, index) => ({
    id: `main-${index + 1}`,
    category: 'main',
    setNumber: index + 1,
    percentage: item.percentage,
    targetWeightKg: roundToIncrement(safeTm * item.percentage, incrementKg),
    targetReps: item.targetReps,
    isAmrap: item.isAmrap,
  }))

  const shouldBuildFsl = (week !== 4 || includeFslOnDeload) && fslSetsCount > 0
  const fslPercentage = mainScheme[0].percentage
  const fslWeightKg = roundToIncrement(safeTm * fslPercentage, incrementKg)

  const fsl: PrescribedSet[] = shouldBuildFsl
    ? Array.from({ length: fslSetsCount }, (_, index) => ({
        id: `fsl-${index + 1}`,
        category: 'fsl',
        setNumber: index + 1,
        percentage: fslPercentage,
        targetWeightKg: fslWeightKg,
        targetReps: fslReps,
        isAmrap: false,
      }))
    : []

  return { warmup, main, fsl }
}

export function shouldSuggestTmRecalibration(
  week: WeekNumber,
  topSetReps: number,
): boolean {
  if (!Number.isFinite(topSetReps) || topSetReps <= 0) {
    return false
  }
  const threshold = TM_RECALIBRATION_MIN_REPS[week]
  if (threshold === null) {
    return false
  }
  return topSetReps >= threshold
}

function summarizeAssistanceGroup(exercises: AssistanceExerciseLog[]): {
  completed: number
  target: number
} {
  let completed = 0
  let target = 0

  for (const exercise of exercises) {
    const expectedSets =
      exercise.targetSets > 0 ? exercise.targetSets : exercise.sets.length
    if (expectedSets <= 0) {
      continue
    }
    const doneSets = exercise.sets.filter((setLog) => setLog.completed).length
    target += expectedSets
    completed += Math.min(expectedSets, doneSets)
  }

  return { completed, target }
}

export function computeAssistanceCompletionRatio(
  assistance: AssistanceExerciseLog[],
): number {
  if (assistance.length === 0) {
    return 0
  }

  const required = assistance.filter((exercise) => !exercise.isOptional)
  const requiredSummary = summarizeAssistanceGroup(required)

  if (requiredSummary.target > 0) {
    const ratio = requiredSummary.completed / requiredSummary.target
    return Number(Math.min(1, Math.max(0, ratio)).toFixed(4))
  }

  const optional = assistance.filter((exercise) => exercise.isOptional)
  const optionalSummary = summarizeAssistanceGroup(optional)

  if (optionalSummary.target > 0) {
    const ratio = optionalSummary.completed / optionalSummary.target
    return Number(Math.min(1, Math.max(0, ratio)).toFixed(4))
  }

  return 0
}

export function calculateSessionXp(session: SessionXpInput): number {
  const baseXp = 50
  const warmupXp = session.warmupSets.filter((set) => set.completed).length * 5
  const mainXp = session.mainSets.filter((set) => set.completed).length * 20
  const fslXp = session.fslSets.filter((set) => set.completed).length * 10

  let amrapBonusXp = 0
  if (session.week !== 4) {
    const amrapSet =
      session.mainSets.find((set) => set.isAmrap) ??
      session.mainSets[session.mainSets.length - 1]
    if (amrapSet) {
      const achievedReps = Math.max(
        session.topSetReps,
        amrapSet.completed ? amrapSet.completedReps : 0,
      )
      const extraReps = Math.max(0, achievedReps - amrapSet.targetReps)
      amrapBonusXp = Math.min(30, extraReps * 5)
    }
  }

  const assistanceRatio = computeAssistanceCompletionRatio(session.assistance)
  const assistanceXp = Math.round(assistanceRatio * 40)
  const cooldownXp = session.cooldownDone ? 15 : 0

  return baseXp + warmupXp + mainXp + amrapBonusXp + fslXp + assistanceXp + cooldownXp
}

export function calculateLevelFromXp(totalXp: number): number {
  if (!Number.isFinite(totalXp) || totalXp <= 0) {
    return 1
  }
  return Math.floor(totalXp / XP_PER_LEVEL) + 1
}

function hasCompletedFullCycle(sessions: WorkoutSession[]): boolean {
  const weeksByCycle = new Map<number, Set<WeekNumber>>()

  for (const session of sessions) {
    const existing = weeksByCycle.get(session.cycle) ?? new Set<WeekNumber>()
    existing.add(session.week)
    weeksByCycle.set(session.cycle, existing)
    if (existing.size === 4) {
      return true
    }
  }

  return false
}

export interface RecalibrationOptions {
  tmRatio?: number
  incrementKg?: number
}

export const DEFAULT_TM_RATIO = 0.9

function normalizeKg(value: number): number {
  const normalized = Number(value.toFixed(4))
  return Object.is(normalized, -0) ? 0 : normalized
}

export function recalibrateProfileFromCycle(
  weightKg: number,
  reps: number,
  options: RecalibrationOptions = {},
): RecalibrationResult {
  const tmRatio =
    options.tmRatio !== undefined &&
    Number.isFinite(options.tmRatio) &&
    options.tmRatio > 0 &&
    options.tmRatio <= 1
      ? options.tmRatio
      : DEFAULT_TM_RATIO
  const incrementKg = options.incrementKg ?? 2.5

  const estimated1RmKg = estimateEpley1Rm(weightKg, reps)
  const suggestedTmKg =
    estimated1RmKg > 0
      ? roundToIncrement(estimated1RmKg * tmRatio, incrementKg)
      : 0

  return {
    estimated1RmKg,
    suggestedTmKg,
    tmRatio,
  }
}

export function calculatePlateLoadout(
  targetWeightKg: number,
  inventory: Pick<EquipmentInventory, 'barWeightKg' | 'platePairs'>,
): PlateLoadoutResult {
  const safeTarget =
    Number.isFinite(targetWeightKg) && targetWeightKg > 0
      ? normalizeKg(targetWeightKg)
      : 0
  const safeBar =
    Number.isFinite(inventory.barWeightKg) && inventory.barWeightKg >= 0
      ? normalizeKg(inventory.barWeightKg)
      : 0

  if (safeTarget <= safeBar) {
    const deltaKg = normalizeKg(safeBar - safeTarget)
    return {
      targetWeightKg: safeTarget,
      achievedWeightKg: safeBar,
      barWeightKg: safeBar,
      perSidePlates: [],
      deltaKg,
      isExact: Math.abs(deltaKg) < 1e-4,
      belowBarWeight: safeTarget < safeBar,
    }
  }

  // Normalize, merge duplicate plate weights and sort descending
  const merged = new Map<number, number>()
  for (const item of inventory.platePairs) {
    if (
      !Number.isFinite(item.weightKg) ||
      item.weightKg <= 0 ||
      !Number.isFinite(item.pairs)
    ) {
      continue
    }
    const wholePairs = Math.floor(item.pairs)
    if (wholePairs <= 0) {
      continue
    }
    const key = normalizeKg(item.weightKg)
    merged.set(key, (merged.get(key) ?? 0) + wholePairs)
  }

  const plates: PlatePair[] = Array.from(merged.entries())
    .map(([weightKg, pairs]) => ({ weightKg, pairs }))
    .sort((a, b) => b.weightKg - a.weightKg)

  const targetPerSide = (safeTarget - safeBar) / 2

  if (plates.length === 0) {
    const deltaKg = normalizeKg(safeBar - safeTarget)
    return {
      targetWeightKg: safeTarget,
      achievedWeightKg: safeBar,
      barWeightKg: safeBar,
      perSidePlates: [],
      deltaKg,
      isExact: false,
      belowBarWeight: false,
    }
  }

  // Precompute max usable pairs per plate type and suffix max weight for pruning
  const maxUsablePairs = plates.map((plate) =>
    Math.min(plate.pairs, Math.ceil(targetPerSide / plate.weightKg) + 1),
  )
  const suffixMaxWeight = new Array<number>(plates.length + 1).fill(0)
  for (let i = plates.length - 1; i >= 0; i -= 1) {
    suffixMaxWeight[i] =
      suffixMaxWeight[i + 1] + plates[i].weightKg * maxUsablePairs[i]
  }

  let bestDiff = targetPerSide
  let bestWeightPerSide = 0
  let bestTotalPlates = 0
  let bestCounts = new Array<number>(plates.length).fill(0)

  const currentCounts = new Array<number>(plates.length).fill(0)
  let visitedNodes = 0
  const MAX_SEARCH_NODES = 10_000
  const EPS = 1e-6

  function considerCandidate(weightPerSide: number, totalPlates: number): void {
    const diff = Math.abs(weightPerSide - targetPerSide)
    if (diff < bestDiff - EPS) {
      bestDiff = diff
      bestWeightPerSide = weightPerSide
      bestTotalPlates = totalPlates
      bestCounts = [...currentCounts]
      return
    }
    if (Math.abs(diff - bestDiff) <= EPS) {
      const candidateUnder = weightPerSide <= targetPerSide + EPS
      const bestUnder = bestWeightPerSide <= targetPerSide + EPS
      if (candidateUnder !== bestUnder) {
        if (candidateUnder) {
          bestWeightPerSide = weightPerSide
          bestTotalPlates = totalPlates
          bestCounts = [...currentCounts]
        }
        return
      }
      if (totalPlates < bestTotalPlates) {
        bestWeightPerSide = weightPerSide
        bestTotalPlates = totalPlates
        bestCounts = [...currentCounts]
      }
    }
  }

  function search(
    index: number,
    accumulatedWeight: number,
    totalPlates: number,
  ): void {
    if (visitedNodes >= MAX_SEARCH_NODES) {
      return
    }
    visitedNodes += 1

    if (index === plates.length) {
      considerCandidate(accumulatedWeight, totalPlates)
      return
    }

    // Prune if even adding all remaining plates cannot beat bestDiff
    if (accumulatedWeight + suffixMaxWeight[index] < targetPerSide - bestDiff - EPS) {
      return
    }
    // Prune if already too far above target
    if (accumulatedWeight - targetPerSide > bestDiff + EPS) {
      return
    }

    const plate = plates[index]
    const maxCount = maxUsablePairs[index]

    // Try heavier plate counts first so exact solutions with fewer plates are found immediately
    for (let count = maxCount; count >= 0; count -= 1) {
      const nextWeight = accumulatedWeight + count * plate.weightKg
      if (nextWeight - targetPerSide > bestDiff + EPS && count > 0) {
        continue
      }
      currentCounts[index] = count
      search(index + 1, nextWeight, totalPlates + count)
      if (bestDiff <= EPS && bestTotalPlates <= 1) {
        break
      }
    }
    currentCounts[index] = 0
  }

  search(0, 0, 0)

  const perSidePlates: PlatePair[] = []
  for (let i = 0; i < plates.length; i += 1) {
    if (bestCounts[i] > 0) {
      perSidePlates.push({
        weightKg: plates[i].weightKg,
        pairs: bestCounts[i],
      })
    }
  }

  const achievedWeightKg = normalizeKg(safeBar + bestWeightPerSide * 2)
  const deltaKg = normalizeKg(achievedWeightKg - safeTarget)

  return {
    targetWeightKg: safeTarget,
    achievedWeightKg,
    barWeightKg: safeBar,
    perSidePlates,
    deltaKg,
    isExact: Math.abs(deltaKg) < 1e-4,
    belowBarWeight: false,
  }
}

export function evaluateBadges(input: EvaluateBadgesInput): Badge[] {
  const { sessions, currentStreak, existingBadges = [] } = input
  const nowIso = input.nowIso ?? new Date().toISOString()

  const existingMap = new Map<BadgeId, Badge>()
  for (const badge of existingBadges) {
    existingMap.set(badge.id, badge)
  }

  const unlockedConditions: Record<BadgeId, boolean> = {
    first_session: sessions.length >= 1,
    amrap_crusher: sessions.some((session) =>
      shouldSuggestTmRecalibration(session.week, session.topSetReps),
    ),
    full_fsl: sessions.some(
      (session) =>
        session.fslSets.length > 0 &&
        session.fslSets.every((set) => set.completed),
    ),
    assistance_hero: sessions.some(
      (session) => computeAssistanceCompletionRatio(session.assistance) >= 1,
    ),
    streak_3: currentStreak >= 3,
    streak_7: currentStreak >= 7,
    deload_master: sessions.some(
      (session) =>
        session.week === 4 &&
        session.mainSets.length > 0 &&
        session.mainSets.every((set) => set.completed),
    ),
    cycle_complete: hasCompletedFullCycle(sessions),
  }

  const badges: Badge[] = []

  for (const badgeId of BADGE_ORDER) {
    const previouslyUnlocked = existingMap.get(badgeId)
    if (previouslyUnlocked) {
      badges.push({
        ...BADGE_CATALOG[badgeId],
        unlockedAt: previouslyUnlocked.unlockedAt ?? nowIso,
      })
      continue
    }

    if (unlockedConditions[badgeId]) {
      badges.push({
        ...BADGE_CATALOG[badgeId],
        unlockedAt: nowIso,
      })
    }
  }

  return badges
}
