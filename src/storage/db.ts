import Dexie, { type EntityTable } from 'dexie'
import {
  calculateLevelFromXp,
  calculateSessionXp,
  estimateEpley1Rm,
  evaluateBadges,
} from '../domain/rules'
import {
  APP_THEMES,
  LIFT_NAMES,
  SESSION_BLOCK_KEYS,
  type AppPreferences,
  type AppTheme,
  type BackupSnapshot,
  type CycleGoal,
  type EquipmentInventory,
  type GamificationProfile,
  type LiftName,
  type LiftProfile,
  type WeekNumber,
  type WorkoutSession,
} from '../domain/types'
import {
  createDefaultCycleGoal,
  createDefaultEquipmentInventory,
  createDefaultPreferences,
  createInitialGamificationProfile,
  createSampleSessions,
  createSeedProfiles,
  DEFAULT_EQUIPMENT_ID,
  DEFAULT_GAMIFICATION_ID,
  DEFAULT_PREFERENCES_ID,
} from './seed-routine'

export const DATABASE_NAME = 'rutina-531-db'
export const BACKUP_SCHEMA_VERSION = 2
export const MAX_STREAK_GAP_DAYS = 3

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupValidationError'
  }
}

export class Rutina531Database extends Dexie {
  profiles!: EntityTable<LiftProfile, 'lift'>
  sessions!: EntityTable<WorkoutSession, 'id'>
  gamification!: EntityTable<GamificationProfile, 'id'>
  equipment!: EntityTable<EquipmentInventory, 'id'>
  cycleGoals!: EntityTable<CycleGoal, 'id'>
  preferences!: EntityTable<AppPreferences, 'id'>

  constructor(name: string = DATABASE_NAME) {
    super(name)
    this.version(1).stores({
      profiles: 'lift, updatedAt',
      sessions: 'id, date, lift, cycle, week, createdAt',
      gamification: 'id, updatedAt',
    })
    this.version(2).stores({
      profiles: 'lift, updatedAt',
      sessions: 'id, date, lift, cycle, week, createdAt',
      gamification: 'id, updatedAt',
      equipment: 'id, updatedAt',
      cycleGoals: 'id, cycle, updatedAt',
      preferences: 'id, updatedAt',
    })
  }
}

export interface StorageBackend {
  getAllProfiles(): Promise<LiftProfile[]>
  getProfile(lift: LiftName): Promise<LiftProfile | undefined>
  putProfile(profile: LiftProfile): Promise<void>
  bulkPutProfiles(profiles: LiftProfile[]): Promise<void>
  clearProfiles(): Promise<void>

  getAllSessions(): Promise<WorkoutSession[]>
  getSession(id: string): Promise<WorkoutSession | undefined>
  putSession(session: WorkoutSession): Promise<void>
  bulkPutSessions(sessions: WorkoutSession[]): Promise<void>
  clearSessions(): Promise<void>

  getGamification(id: string): Promise<GamificationProfile | undefined>
  putGamification(profile: GamificationProfile): Promise<void>
  clearGamification(): Promise<void>

  getEquipment(id: string): Promise<EquipmentInventory | undefined>
  putEquipment(inventory: EquipmentInventory): Promise<void>
  clearEquipment(): Promise<void>

  getAllCycleGoals(): Promise<CycleGoal[]>
  putCycleGoal(goal: CycleGoal): Promise<void>
  bulkPutCycleGoals(goals: CycleGoal[]): Promise<void>
  clearCycleGoals(): Promise<void>

  getPreferences(id: string): Promise<AppPreferences | undefined>
  putPreferences(preferences: AppPreferences): Promise<void>
  clearPreferences(): Promise<void>

  runInTransaction<T>(fn: () => Promise<T>): Promise<T>
}

export interface EnsureSeedDataOptions {
  nowIso?: string
  includeSampleSessions?: boolean
}

export interface EnsureSeedDataResult {
  profiles: LiftProfile[]
  gamification: GamificationProfile
  equipment: EquipmentInventory
  cycleGoals: CycleGoal[]
  preferences: AppPreferences
  seededProfilesCount: number
  seededSessionsCount: number
  seededGamification: boolean
  seededEquipment: boolean
  seededCycleGoalsCount: number
  seededPreferences: boolean
}

export interface SaveWorkoutSessionOptions {
  nowIso?: string
  maxStreakGapDays?: number
}

export interface SaveWorkoutSessionResult {
  session: WorkoutSession
  gamification: GamificationProfile
}

export interface StorageRepository {
  ensureSeedData(options?: EnsureSeedDataOptions): Promise<EnsureSeedDataResult>
  getProfiles(): Promise<LiftProfile[]>
  getProfile(lift: LiftName): Promise<LiftProfile | undefined>
  saveProfile(profile: LiftProfile): Promise<LiftProfile>
  getSessions(): Promise<WorkoutSession[]>
  getSession(id: string): Promise<WorkoutSession | undefined>
  getGamificationProfile(): Promise<GamificationProfile | undefined>
  getEquipment(): Promise<EquipmentInventory | undefined>
  saveEquipment(inventory: EquipmentInventory): Promise<EquipmentInventory>
  getCycleGoals(): Promise<CycleGoal[]>
  getCycleGoal(cycle: number): Promise<CycleGoal | undefined>
  saveCycleGoal(goal: CycleGoal): Promise<CycleGoal>
  getPreferences(): Promise<AppPreferences | undefined>
  savePreferences(preferences: AppPreferences): Promise<AppPreferences>
  saveWorkoutSession(
    session: WorkoutSession,
    options?: SaveWorkoutSessionOptions,
  ): Promise<SaveWorkoutSessionResult>
  exportBackupSnapshot(nowIso?: string): Promise<BackupSnapshot>
  exportBackupJson(nowIso?: string): Promise<string>
  importBackupSnapshot(raw: unknown): Promise<BackupSnapshot>
  importBackupJson(json: string): Promise<BackupSnapshot>
}

function cloneValue<T>(value: T): T {
  return structuredClone(value)
}

export function createDexieStorageBackend(
  db: Rutina531Database,
): StorageBackend {
  return {
    getAllProfiles: () => db.profiles.toArray(),
    getProfile: (lift) => db.profiles.get(lift),
    putProfile: async (profile) => {
      await db.profiles.put(profile)
    },
    bulkPutProfiles: async (profiles) => {
      if (profiles.length > 0) {
        await db.profiles.bulkPut(profiles)
      }
    },
    clearProfiles: () => db.profiles.clear(),

    getAllSessions: () => db.sessions.toArray(),
    getSession: (id) => db.sessions.get(id),
    putSession: async (session) => {
      await db.sessions.put(session)
    },
    bulkPutSessions: async (sessions) => {
      if (sessions.length > 0) {
        await db.sessions.bulkPut(sessions)
      }
    },
    clearSessions: () => db.sessions.clear(),

    getGamification: (id) => db.gamification.get(id),
    putGamification: async (profile) => {
      await db.gamification.put(profile)
    },
    clearGamification: () => db.gamification.clear(),

    getEquipment: (id) => db.equipment.get(id),
    putEquipment: async (inventory) => {
      await db.equipment.put(inventory)
    },
    clearEquipment: () => db.equipment.clear(),

    getAllCycleGoals: () => db.cycleGoals.toArray(),
    putCycleGoal: async (goal) => {
      await db.cycleGoals.put(goal)
    },
    bulkPutCycleGoals: async (goals) => {
      if (goals.length > 0) {
        await db.cycleGoals.bulkPut(goals)
      }
    },
    clearCycleGoals: () => db.cycleGoals.clear(),

    getPreferences: (id) => db.preferences.get(id),
    putPreferences: async (preferences) => {
      await db.preferences.put(preferences)
    },
    clearPreferences: () => db.preferences.clear(),

    runInTransaction: <T>(fn: () => Promise<T>) =>
      db.transaction(
        'rw',
        [
          db.profiles,
          db.sessions,
          db.gamification,
          db.equipment,
          db.cycleGoals,
          db.preferences,
        ],
        fn,
      ),
  }
}

export function createInMemoryStorageBackend(): StorageBackend {
  let profiles = new Map<LiftName, LiftProfile>()
  let sessions = new Map<string, WorkoutSession>()
  let gamification = new Map<string, GamificationProfile>()
  let equipment = new Map<string, EquipmentInventory>()
  let cycleGoals = new Map<string, CycleGoal>()
  let preferences = new Map<string, AppPreferences>()
  let transactionDepth = 0

  return {
    getAllProfiles: async () =>
      Array.from(profiles.values()).map((item) => cloneValue(item)),
    getProfile: async (lift) => {
      const found = profiles.get(lift)
      return found ? cloneValue(found) : undefined
    },
    putProfile: async (profile) => {
      profiles.set(profile.lift, cloneValue(profile))
    },
    bulkPutProfiles: async (items) => {
      for (const item of items) {
        profiles.set(item.lift, cloneValue(item))
      }
    },
    clearProfiles: async () => {
      profiles.clear()
    },

    getAllSessions: async () =>
      Array.from(sessions.values()).map((item) => cloneValue(item)),
    getSession: async (id) => {
      const found = sessions.get(id)
      return found ? cloneValue(found) : undefined
    },
    putSession: async (session) => {
      sessions.set(session.id, cloneValue(session))
    },
    bulkPutSessions: async (items) => {
      for (const item of items) {
        sessions.set(item.id, cloneValue(item))
      }
    },
    clearSessions: async () => {
      sessions.clear()
    },

    getGamification: async (id) => {
      const found = gamification.get(id)
      return found ? cloneValue(found) : undefined
    },
    putGamification: async (profile) => {
      gamification.set(profile.id, cloneValue(profile))
    },
    clearGamification: async () => {
      gamification.clear()
    },

    getEquipment: async (id) => {
      const found = equipment.get(id)
      return found ? cloneValue(found) : undefined
    },
    putEquipment: async (inventory) => {
      equipment.set(inventory.id, cloneValue(inventory))
    },
    clearEquipment: async () => {
      equipment.clear()
    },

    getAllCycleGoals: async () =>
      Array.from(cycleGoals.values()).map((item) => cloneValue(item)),
    putCycleGoal: async (goal) => {
      cycleGoals.set(goal.id, cloneValue(goal))
    },
    bulkPutCycleGoals: async (items) => {
      for (const item of items) {
        cycleGoals.set(item.id, cloneValue(item))
      }
    },
    clearCycleGoals: async () => {
      cycleGoals.clear()
    },

    getPreferences: async (id) => {
      const found = preferences.get(id)
      return found ? cloneValue(found) : undefined
    },
    putPreferences: async (item) => {
      preferences.set(item.id, cloneValue(item))
    },
    clearPreferences: async () => {
      preferences.clear()
    },

    runInTransaction: async <T>(fn: () => Promise<T>) => {
      const isOuter = transactionDepth === 0
      const profilesBackup = isOuter ? cloneValue(profiles) : null
      const sessionsBackup = isOuter ? cloneValue(sessions) : null
      const gamificationBackup = isOuter ? cloneValue(gamification) : null
      const equipmentBackup = isOuter ? cloneValue(equipment) : null
      const cycleGoalsBackup = isOuter ? cloneValue(cycleGoals) : null
      const preferencesBackup = isOuter ? cloneValue(preferences) : null

      transactionDepth += 1
      try {
        return await fn()
      } catch (error) {
        if (
          isOuter &&
          profilesBackup &&
          sessionsBackup &&
          gamificationBackup &&
          equipmentBackup &&
          cycleGoalsBackup &&
          preferencesBackup
        ) {
          profiles = profilesBackup
          sessions = sessionsBackup
          gamification = gamificationBackup
          equipment = equipmentBackup
          cycleGoals = cycleGoalsBackup
          preferences = preferencesBackup
        }
        throw error
      } finally {
        transactionDepth -= 1
      }
    },
  }
}

function normalizeDateKey(dateValue: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(dateValue.trim())
  return match ? match[1] : null
}

function parseUtcDayMs(dateKey: string): number | null {
  const parts = dateKey.split('-').map((segment) => Number(segment))
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part))) {
    return null
  }
  const [year, month, day] = parts
  const ms = Date.UTC(year, month - 1, day)
  return Number.isFinite(ms) ? ms : null
}

function computeStreakStats(
  sessions: WorkoutSession[],
  maxStreakGapDays: number,
): {
  currentStreak: number
  longestStreak: number
  lastSessionDate?: string
} {
  const uniqueDateKeys = Array.from(
    new Set(
      sessions
        .map((session) => normalizeDateKey(session.date))
        .filter((dateKey): dateKey is string => dateKey !== null),
    ),
  ).sort()

  if (uniqueDateKeys.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastSessionDate: undefined,
    }
  }

  let runningStreak = 1
  let longestStreak = 1

  for (let index = 1; index < uniqueDateKeys.length; index += 1) {
    const previousMs = parseUtcDayMs(uniqueDateKeys[index - 1])
    const currentMs = parseUtcDayMs(uniqueDateKeys[index])

    if (previousMs !== null && currentMs !== null) {
      const diffDays = Math.round((currentMs - previousMs) / 86_400_000)
      if (diffDays <= maxStreakGapDays) {
        runningStreak += 1
      } else {
        runningStreak = 1
      }
    } else {
      runningStreak = 1
    }

    if (runningStreak > longestStreak) {
      longestStreak = runningStreak
    }
  }

  return {
    currentStreak: runningStreak,
    longestStreak,
    lastSessionDate: uniqueDateKeys[uniqueDateKeys.length - 1],
  }
}

function resolveSessionMetrics(session: WorkoutSession): WorkoutSession {
  const amrapSet =
    session.mainSets.find((set) => set.isAmrap) ??
    session.mainSets[session.mainSets.length - 1]

  const resolvedTopSetReps =
    Number.isFinite(session.topSetReps) && session.topSetReps > 0
      ? session.topSetReps
      : amrapSet?.completed && Number.isFinite(amrapSet.completedReps)
        ? amrapSet.completedReps
        : 0

  let computed1Rm = 0
  if (amrapSet && amrapSet.weightKg > 0 && resolvedTopSetReps > 0) {
    computed1Rm = estimateEpley1Rm(amrapSet.weightKg, resolvedTopSetReps)
  } else {
    for (const set of session.mainSets) {
      if (set.completed && set.weightKg > 0 && set.completedReps > 0) {
        const candidate = estimateEpley1Rm(set.weightKg, set.completedReps)
        if (candidate > computed1Rm) {
          computed1Rm = candidate
        }
      }
    }
  }

  const estimated1RmKg =
    computed1Rm > 0
      ? computed1Rm
      : Number.isFinite(session.estimated1RmKg) && session.estimated1RmKg > 0
        ? session.estimated1RmKg
        : 0

  const withMetrics: WorkoutSession = {
    ...session,
    topSetReps: resolvedTopSetReps,
    estimated1RmKg,
  }

  return {
    ...withMetrics,
    xpEarned: calculateSessionXp(withMetrics),
  }
}

function buildUpdatedGamification(
  allSessions: WorkoutSession[],
  existing: GamificationProfile | undefined,
  nowIso: string,
  maxStreakGapDays: number,
): GamificationProfile {
  const base = existing ?? createInitialGamificationProfile(nowIso)

  const sortedSessions = [...allSessions].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date)
    if (byDate !== 0) {
      return byDate
    }
    return a.createdAt.localeCompare(b.createdAt)
  })

  const totalXp = sortedSessions.reduce(
    (sum, session) => sum + (Number.isFinite(session.xpEarned) ? session.xpEarned : 0),
    0,
  )
  const level = calculateLevelFromXp(totalXp)

  const streakStats = computeStreakStats(sortedSessions, maxStreakGapDays)
  const longestStreak = Math.max(base.longestStreak, streakStats.longestStreak)

  const bestEstimated1RmKg: Partial<Record<LiftName, number>> = {}
  for (const session of sortedSessions) {
    if (
      !Number.isFinite(session.estimated1RmKg) ||
      session.estimated1RmKg <= 0
    ) {
      continue
    }
    const currentBest = bestEstimated1RmKg[session.lift] ?? 0
    if (session.estimated1RmKg > currentBest) {
      bestEstimated1RmKg[session.lift] = session.estimated1RmKg
    }
  }

  const unlockedBadges = evaluateBadges({
    sessions: sortedSessions,
    currentStreak: streakStats.currentStreak,
    existingBadges: base.unlockedBadges,
    nowIso,
  })

  return {
    id: base.id || DEFAULT_GAMIFICATION_ID,
    totalXp,
    level,
    currentStreak: streakStats.currentStreak,
    longestStreak,
    sessionsCompleted: sortedSessions.length,
    lastSessionDate: streakStats.lastSessionDate,
    bestEstimated1RmKg,
    unlockedBadges,
    updatedAt: nowIso,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLiftName(value: unknown): value is LiftName {
  return (
    typeof value === 'string' &&
    (LIFT_NAMES as readonly string[]).includes(value)
  )
}

function isWeekNumber(value: unknown): value is WeekNumber {
  return value === 1 || value === 2 || value === 3 || value === 4
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function assertValidLiftProfile(
  item: unknown,
  index: number,
): asserts item is LiftProfile {
  if (!isRecord(item)) {
    throw new BackupValidationError(
      `profiles[${index}] debe ser un objeto válido.`,
    )
  }
  if (!isLiftName(item.lift)) {
    throw new BackupValidationError(
      `profiles[${index}].lift no es un levantamiento 5/3/1 válido.`,
    )
  }
  if (
    !isFiniteNumber(item.rm_kg) ||
    !isFiniteNumber(item.tm_kg) ||
    !isFiniteNumber(item.incrementKg) ||
    !isFiniteNumber(item.currentCycle) ||
    !isWeekNumber(item.currentWeek) ||
    !isNonEmptyString(item.updatedAt)
  ) {
    throw new BackupValidationError(
      `profiles[${index}] tiene campos numéricos o de fecha inválidos.`,
    )
  }
}

function isAppTheme(value: unknown): value is AppTheme {
  return (
    typeof value === 'string' &&
    (APP_THEMES as readonly string[]).includes(value)
  )
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0
}

function assertValidWorkoutSession(
  item: unknown,
  index: number,
): asserts item is WorkoutSession {
  if (!isRecord(item)) {
    throw new BackupValidationError(
      `sessions[${index}] debe ser un objeto válido.`,
    )
  }
  if (
    !isNonEmptyString(item.id) ||
    !isNonEmptyString(item.date) ||
    !isLiftName(item.lift) ||
    !isFiniteNumber(item.cycle) ||
    !isWeekNumber(item.week) ||
    !isFiniteNumber(item.rm_kg) ||
    !isFiniteNumber(item.tm_kg) ||
    !Array.isArray(item.warmupSets) ||
    !Array.isArray(item.mainSets) ||
    !Array.isArray(item.fslSets) ||
    !Array.isArray(item.assistance) ||
    typeof item.cooldownDone !== 'boolean' ||
    !isFiniteNumber(item.topSetReps) ||
    !isFiniteNumber(item.estimated1RmKg) ||
    !isFiniteNumber(item.xpEarned) ||
    !isNonEmptyString(item.createdAt)
  ) {
    throw new BackupValidationError(
      `sessions[${index}] no cumple con la estructura de WorkoutSession.`,
    )
  }

  if (item.durationSec !== undefined && !isNonNegativeNumber(item.durationSec)) {
    throw new BackupValidationError(
      `sessions[${index}].durationSec debe ser un número no negativo.`,
    )
  }

  if (item.blockDurationsSec !== undefined) {
    if (!isRecord(item.blockDurationsSec)) {
      throw new BackupValidationError(
        `sessions[${index}].blockDurationsSec debe ser un objeto válido.`,
      )
    }
    for (const [key, value] of Object.entries(item.blockDurationsSec)) {
      if (!(SESSION_BLOCK_KEYS as readonly string[]).includes(key)) {
        throw new BackupValidationError(
          `sessions[${index}].blockDurationsSec contiene un bloque inválido: ${key}.`,
        )
      }
      if (value !== undefined && !isNonNegativeNumber(value)) {
        throw new BackupValidationError(
          `sessions[${index}].blockDurationsSec.${key} debe ser un número no negativo.`,
        )
      }
    }
  }
}

function assertValidGamificationProfile(
  item: unknown,
): asserts item is GamificationProfile {
  if (!isRecord(item)) {
    throw new BackupValidationError(
      'gamification debe ser un objeto válido o null.',
    )
  }
  if (
    !isNonEmptyString(item.id) ||
    !isFiniteNumber(item.totalXp) ||
    !isFiniteNumber(item.level) ||
    !isFiniteNumber(item.currentStreak) ||
    !isFiniteNumber(item.longestStreak) ||
    !isFiniteNumber(item.sessionsCompleted) ||
    !isRecord(item.bestEstimated1RmKg) ||
    !Array.isArray(item.unlockedBadges) ||
    !isNonEmptyString(item.updatedAt)
  ) {
    throw new BackupValidationError(
      'gamification no cumple con la estructura de GamificationProfile.',
    )
  }
}

function assertValidEquipmentInventory(
  item: unknown,
): asserts item is EquipmentInventory {
  if (!isRecord(item)) {
    throw new BackupValidationError(
      'equipment debe ser un objeto válido o null.',
    )
  }
  if (
    !isNonEmptyString(item.id) ||
    !isNonNegativeNumber(item.barWeightKg) ||
    !Array.isArray(item.platePairs) ||
    typeof item.hasDumbbells !== 'boolean' ||
    typeof item.hasBands !== 'boolean' ||
    typeof item.hasBench !== 'boolean' ||
    typeof item.hasRack !== 'boolean' ||
    typeof item.hasPullupBar !== 'boolean' ||
    !isNonEmptyString(item.updatedAt)
  ) {
    throw new BackupValidationError(
      'equipment no cumple con la estructura de EquipmentInventory.',
    )
  }
  for (let index = 0; index < item.platePairs.length; index += 1) {
    const plate = item.platePairs[index]
    if (
      !isRecord(plate) ||
      !isFiniteNumber(plate.weightKg) ||
      plate.weightKg <= 0 ||
      !isNonNegativeNumber(plate.pairs) ||
      !Number.isInteger(plate.pairs)
    ) {
      throw new BackupValidationError(
        `equipment.platePairs[${index}] tiene peso o cantidad de pares inválidos.`,
      )
    }
  }
}

function assertValidCycleGoal(
  item: unknown,
  index: number,
): asserts item is CycleGoal {
  if (!isRecord(item)) {
    throw new BackupValidationError(
      `cycleGoals[${index}] debe ser un objeto válido.`,
    )
  }
  if (
    !isNonEmptyString(item.id) ||
    !isFiniteNumber(item.cycle) ||
    !Number.isInteger(item.cycle) ||
    item.cycle < 1 ||
    !isFiniteNumber(item.targetSessions) ||
    !Number.isInteger(item.targetSessions) ||
    item.targetSessions < 1 ||
    !isRecord(item.target1RmByLift) ||
    typeof item.rewardTitle !== 'string' ||
    !isNonEmptyString(item.updatedAt)
  ) {
    throw new BackupValidationError(
      `cycleGoals[${index}] no cumple con la estructura de CycleGoal.`,
    )
  }
  for (const [liftKey, targetValue] of Object.entries(item.target1RmByLift)) {
    if (!isLiftName(liftKey)) {
      throw new BackupValidationError(
        `cycleGoals[${index}].target1RmByLift contiene un levantamiento inválido: ${liftKey}.`,
      )
    }
    if (targetValue !== undefined && !isNonNegativeNumber(targetValue)) {
      throw new BackupValidationError(
        `cycleGoals[${index}].target1RmByLift.${liftKey} debe ser un número no negativo.`,
      )
    }
  }
}

function assertValidAppPreferences(
  item: unknown,
): asserts item is AppPreferences {
  if (!isRecord(item)) {
    throw new BackupValidationError(
      'preferences debe ser un objeto válido o null.',
    )
  }
  if (
    !isNonEmptyString(item.id) ||
    !isAppTheme(item.theme) ||
    !isNonNegativeNumber(item.defaultRestSec) ||
    typeof item.soundEnabled !== 'boolean' ||
    typeof item.vibrationEnabled !== 'boolean' ||
    !isNonEmptyString(item.updatedAt)
  ) {
    throw new BackupValidationError(
      'preferences no cumple con la estructura de AppPreferences.',
    )
  }
}

export function validateBackupSnapshot(raw: unknown): BackupSnapshot {
  if (!isRecord(raw)) {
    throw new BackupValidationError(
      'El respaldo debe ser un objeto JSON válido.',
    )
  }

  if (
    !isFiniteNumber(raw.schemaVersion) ||
    !Number.isInteger(raw.schemaVersion) ||
    raw.schemaVersion < 1 ||
    raw.schemaVersion > BACKUP_SCHEMA_VERSION
  ) {
    throw new BackupValidationError(
      `schemaVersion inválido o no soportado (esperado: 1..${BACKUP_SCHEMA_VERSION}).`,
    )
  }

  if (!isNonEmptyString(raw.exportedAt)) {
    throw new BackupValidationError('exportedAt debe ser una fecha ISO válida.')
  }

  if (!Array.isArray(raw.profiles)) {
    throw new BackupValidationError('profiles debe ser un arreglo.')
  }
  for (let index = 0; index < raw.profiles.length; index += 1) {
    assertValidLiftProfile(raw.profiles[index], index)
  }

  if (!Array.isArray(raw.sessions)) {
    throw new BackupValidationError('sessions debe ser un arreglo.')
  }
  for (let index = 0; index < raw.sessions.length; index += 1) {
    assertValidWorkoutSession(raw.sessions[index], index)
  }

  if (raw.gamification !== null) {
    assertValidGamificationProfile(raw.gamification)
  }

  let equipment: EquipmentInventory | null | undefined
  if (raw.equipment !== undefined) {
    if (raw.equipment !== null) {
      assertValidEquipmentInventory(raw.equipment)
    }
    equipment = raw.equipment
  }

  let cycleGoals: CycleGoal[] | undefined
  if (raw.cycleGoals !== undefined) {
    if (!Array.isArray(raw.cycleGoals)) {
      throw new BackupValidationError('cycleGoals debe ser un arreglo.')
    }
    for (let index = 0; index < raw.cycleGoals.length; index += 1) {
      assertValidCycleGoal(raw.cycleGoals[index], index)
    }
    cycleGoals = raw.cycleGoals
  }

  let preferences: AppPreferences | null | undefined
  if (raw.preferences !== undefined) {
    if (raw.preferences !== null) {
      assertValidAppPreferences(raw.preferences)
    }
    preferences = raw.preferences
  }

  const normalized: BackupSnapshot = {
    schemaVersion: raw.schemaVersion,
    exportedAt: raw.exportedAt,
    profiles: raw.profiles,
    sessions: raw.sessions,
    gamification: raw.gamification,
  }

  if (equipment !== undefined) {
    normalized.equipment = equipment
  }
  if (cycleGoals !== undefined) {
    normalized.cycleGoals = cycleGoals
  }
  if (preferences !== undefined) {
    normalized.preferences = preferences
  }

  return cloneValue(normalized)
}

export function createStorageRepository(
  backend: StorageBackend,
): StorageRepository {
  async function ensureSeedData(
    options: EnsureSeedDataOptions = {},
  ): Promise<EnsureSeedDataResult> {
    const nowIso = options.nowIso ?? new Date().toISOString()
    const includeSampleSessions = options.includeSampleSessions ?? false

    return backend.runInTransaction(async () => {
      const existingProfiles = await backend.getAllProfiles()
      const existingLifts = new Set(existingProfiles.map((item) => item.lift))
      const missingProfiles = createSeedProfiles(nowIso).filter(
        (profile) => !existingLifts.has(profile.lift),
      )

      if (missingProfiles.length > 0) {
        await backend.bulkPutProfiles(missingProfiles)
      }

      let gamification = await backend.getGamification(DEFAULT_GAMIFICATION_ID)
      let seededGamification = false

      if (!gamification) {
        gamification = createInitialGamificationProfile(nowIso)
        await backend.putGamification(gamification)
        seededGamification = true
      }

      let equipment = await backend.getEquipment(DEFAULT_EQUIPMENT_ID)
      let seededEquipment = false

      if (!equipment) {
        equipment = createDefaultEquipmentInventory(nowIso)
        await backend.putEquipment(equipment)
        seededEquipment = true
      }

      let cycleGoals = await backend.getAllCycleGoals()
      let seededCycleGoalsCount = 0

      if (cycleGoals.length === 0) {
        const defaultGoal = createDefaultCycleGoal(nowIso, 1)
        await backend.putCycleGoal(defaultGoal)
        cycleGoals = [defaultGoal]
        seededCycleGoalsCount = 1
      }

      let preferences = await backend.getPreferences(DEFAULT_PREFERENCES_ID)
      let seededPreferences = false

      if (!preferences) {
        preferences = createDefaultPreferences(nowIso)
        await backend.putPreferences(preferences)
        seededPreferences = true
      }

      let seededSessionsCount = 0
      if (includeSampleSessions) {
        const existingSessions = await backend.getAllSessions()
        if (existingSessions.length === 0) {
          const sampleSessions = createSampleSessions(nowIso).map(
            resolveSessionMetrics,
          )
          await backend.bulkPutSessions(sampleSessions)
          seededSessionsCount = sampleSessions.length

          gamification = buildUpdatedGamification(
            sampleSessions,
            gamification,
            nowIso,
            MAX_STREAK_GAP_DAYS,
          )
          await backend.putGamification(gamification)
        }
      }

      const profiles = await backend.getAllProfiles()

      return {
        profiles,
        gamification,
        equipment,
        cycleGoals,
        preferences,
        seededProfilesCount: missingProfiles.length,
        seededSessionsCount,
        seededGamification,
        seededEquipment,
        seededCycleGoalsCount,
        seededPreferences,
      }
    })
  }

  async function saveWorkoutSession(
    session: WorkoutSession,
    options: SaveWorkoutSessionOptions = {},
  ): Promise<SaveWorkoutSessionResult> {
    const nowIso = options.nowIso ?? new Date().toISOString()
    const maxStreakGapDays = options.maxStreakGapDays ?? MAX_STREAK_GAP_DAYS

    return backend.runInTransaction(async () => {
      const normalizedSession = resolveSessionMetrics(session)
      await backend.putSession(normalizedSession)

      const allSessions = await backend.getAllSessions()
      const existingGamification = await backend.getGamification(
        DEFAULT_GAMIFICATION_ID,
      )
      const updatedGamification = buildUpdatedGamification(
        allSessions,
        existingGamification,
        nowIso,
        maxStreakGapDays,
      )
      await backend.putGamification(updatedGamification)

      return {
        session: normalizedSession,
        gamification: updatedGamification,
      }
    })
  }

  async function exportBackupSnapshot(
    nowIso: string = new Date().toISOString(),
  ): Promise<BackupSnapshot> {
    const [profiles, sessions, gamification, equipment, cycleGoals, preferences] =
      await Promise.all([
        backend.getAllProfiles(),
        backend.getAllSessions(),
        backend.getGamification(DEFAULT_GAMIFICATION_ID),
        backend.getEquipment(DEFAULT_EQUIPMENT_ID),
        backend.getAllCycleGoals(),
        backend.getPreferences(DEFAULT_PREFERENCES_ID),
      ])

    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: nowIso,
      profiles,
      sessions,
      gamification: gamification ?? null,
      equipment: equipment ?? null,
      cycleGoals,
      preferences: preferences ?? null,
    }
  }

  async function exportBackupJson(nowIso?: string): Promise<string> {
    const snapshot = await exportBackupSnapshot(nowIso)
    return JSON.stringify(snapshot, null, 2)
  }

  async function importBackupSnapshot(raw: unknown): Promise<BackupSnapshot> {
    const snapshot = validateBackupSnapshot(raw)

    await backend.runInTransaction(async () => {
      await backend.clearProfiles()
      await backend.clearSessions()
      await backend.clearGamification()

      if (snapshot.profiles.length > 0) {
        await backend.bulkPutProfiles(snapshot.profiles)
      }
      if (snapshot.sessions.length > 0) {
        await backend.bulkPutSessions(snapshot.sessions)
      }
      if (snapshot.gamification !== null) {
        await backend.putGamification(snapshot.gamification)
      }

      if (snapshot.equipment !== undefined) {
        await backend.clearEquipment()
        if (snapshot.equipment !== null) {
          await backend.putEquipment({
            ...snapshot.equipment,
            id: DEFAULT_EQUIPMENT_ID,
          })
        }
      } else if (!(await backend.getEquipment(DEFAULT_EQUIPMENT_ID))) {
        await backend.putEquipment(
          createDefaultEquipmentInventory(snapshot.exportedAt),
        )
      }

      if (snapshot.cycleGoals !== undefined) {
        await backend.clearCycleGoals()
        if (snapshot.cycleGoals.length > 0) {
          await backend.bulkPutCycleGoals(snapshot.cycleGoals)
        }
      } else if ((await backend.getAllCycleGoals()).length === 0) {
        await backend.putCycleGoal(
          createDefaultCycleGoal(snapshot.exportedAt, 1),
        )
      }

      if (snapshot.preferences !== undefined) {
        await backend.clearPreferences()
        if (snapshot.preferences !== null) {
          await backend.putPreferences({
            ...snapshot.preferences,
            id: DEFAULT_PREFERENCES_ID,
          })
        }
      } else if (!(await backend.getPreferences(DEFAULT_PREFERENCES_ID))) {
        await backend.putPreferences(
          createDefaultPreferences(snapshot.exportedAt),
        )
      }
    })

    return snapshot
  }

  async function importBackupJson(json: string): Promise<BackupSnapshot> {
    let parsed: unknown
    try {
      parsed = JSON.parse(json)
    } catch {
      throw new BackupValidationError('El archivo JSON de respaldo está mal formado.')
    }
    return importBackupSnapshot(parsed)
  }

  return {
    ensureSeedData,
    getProfiles: () => backend.getAllProfiles(),
    getProfile: (lift) => backend.getProfile(lift),
    saveProfile: async (profile) => {
      await backend.putProfile(profile)
      return profile
    },
    getSessions: () => backend.getAllSessions(),
    getSession: (id) => backend.getSession(id),
    getGamificationProfile: () =>
      backend.getGamification(DEFAULT_GAMIFICATION_ID),
    getEquipment: () => backend.getEquipment(DEFAULT_EQUIPMENT_ID),
    saveEquipment: async (inventory) => {
      const normalized: EquipmentInventory = {
        ...inventory,
        id: inventory.id || DEFAULT_EQUIPMENT_ID,
      }
      await backend.putEquipment(normalized)
      return normalized
    },
    getCycleGoals: () => backend.getAllCycleGoals(),
    getCycleGoal: async (cycle) => {
      const goals = await backend.getAllCycleGoals()
      return goals.find((goal) => goal.cycle === cycle)
    },
    saveCycleGoal: async (goal) => {
      await backend.putCycleGoal(goal)
      return goal
    },
    getPreferences: () => backend.getPreferences(DEFAULT_PREFERENCES_ID),
    savePreferences: async (preferences) => {
      const normalized: AppPreferences = {
        ...preferences,
        id: preferences.id || DEFAULT_PREFERENCES_ID,
      }
      await backend.putPreferences(normalized)
      return normalized
    },
    saveWorkoutSession,
    exportBackupSnapshot,
    exportBackupJson,
    importBackupSnapshot,
    importBackupJson,
  }
}

let defaultDbInstance: Rutina531Database | null = null
let defaultRepositoryInstance: StorageRepository | null = null

export function getDefaultDatabase(): Rutina531Database {
  if (!defaultDbInstance) {
    defaultDbInstance = new Rutina531Database()
  }
  return defaultDbInstance
}

export function getDefaultStorageRepository(): StorageRepository {
  if (!defaultRepositoryInstance) {
    defaultRepositoryInstance = createStorageRepository(
      createDexieStorageBackend(getDefaultDatabase()),
    )
  }
  return defaultRepositoryInstance
}

export const ensureSeedData = (
  options?: EnsureSeedDataOptions,
): Promise<EnsureSeedDataResult> =>
  getDefaultStorageRepository().ensureSeedData(options)

export const getProfiles = (): Promise<LiftProfile[]> =>
  getDefaultStorageRepository().getProfiles()

export const getProfile = (lift: LiftName): Promise<LiftProfile | undefined> =>
  getDefaultStorageRepository().getProfile(lift)

export const saveProfile = (profile: LiftProfile): Promise<LiftProfile> =>
  getDefaultStorageRepository().saveProfile(profile)

export const getSessions = (): Promise<WorkoutSession[]> =>
  getDefaultStorageRepository().getSessions()

export const getSession = (id: string): Promise<WorkoutSession | undefined> =>
  getDefaultStorageRepository().getSession(id)

export const getGamificationProfile = (): Promise<
  GamificationProfile | undefined
> => getDefaultStorageRepository().getGamificationProfile()

export const getEquipment = (): Promise<EquipmentInventory | undefined> =>
  getDefaultStorageRepository().getEquipment()

export const saveEquipment = (
  inventory: EquipmentInventory,
): Promise<EquipmentInventory> =>
  getDefaultStorageRepository().saveEquipment(inventory)

export const getCycleGoals = (): Promise<CycleGoal[]> =>
  getDefaultStorageRepository().getCycleGoals()

export const getCycleGoal = (cycle: number): Promise<CycleGoal | undefined> =>
  getDefaultStorageRepository().getCycleGoal(cycle)

export const saveCycleGoal = (goal: CycleGoal): Promise<CycleGoal> =>
  getDefaultStorageRepository().saveCycleGoal(goal)

export const getPreferences = (): Promise<AppPreferences | undefined> =>
  getDefaultStorageRepository().getPreferences()

export const savePreferences = (
  preferences: AppPreferences,
): Promise<AppPreferences> =>
  getDefaultStorageRepository().savePreferences(preferences)

export const saveWorkoutSession = (
  session: WorkoutSession,
  options?: SaveWorkoutSessionOptions,
): Promise<SaveWorkoutSessionResult> =>
  getDefaultStorageRepository().saveWorkoutSession(session, options)

export const exportBackupSnapshot = (
  nowIso?: string,
): Promise<BackupSnapshot> =>
  getDefaultStorageRepository().exportBackupSnapshot(nowIso)

export const exportBackupJson = (nowIso?: string): Promise<string> =>
  getDefaultStorageRepository().exportBackupJson(nowIso)

export const importBackupSnapshot = (raw: unknown): Promise<BackupSnapshot> =>
  getDefaultStorageRepository().importBackupSnapshot(raw)

export const importBackupJson = (json: string): Promise<BackupSnapshot> =>
  getDefaultStorageRepository().importBackupJson(json)
