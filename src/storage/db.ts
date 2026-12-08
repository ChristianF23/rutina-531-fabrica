import Dexie, { type EntityTable } from 'dexie'
import {
  calculateLevelFromXp,
  calculateSessionXp,
  estimateEpley1Rm,
  evaluateBadges,
} from '../domain/rules'
import {
  LIFT_NAMES,
  type BackupSnapshot,
  type GamificationProfile,
  type LiftName,
  type LiftProfile,
  type WeekNumber,
  type WorkoutSession,
} from '../domain/types'
import {
  createInitialGamificationProfile,
  createSampleSessions,
  createSeedProfiles,
  DEFAULT_GAMIFICATION_ID,
} from './seed-routine'

export const DATABASE_NAME = 'rutina-531-db'
export const BACKUP_SCHEMA_VERSION = 1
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

  constructor(name: string = DATABASE_NAME) {
    super(name)
    this.version(1).stores({
      profiles: 'lift, updatedAt',
      sessions: 'id, date, lift, cycle, week, createdAt',
      gamification: 'id, updatedAt',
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

  runInTransaction<T>(fn: () => Promise<T>): Promise<T>
}

export interface EnsureSeedDataOptions {
  nowIso?: string
  includeSampleSessions?: boolean
}

export interface EnsureSeedDataResult {
  profiles: LiftProfile[]
  gamification: GamificationProfile
  seededProfilesCount: number
  seededSessionsCount: number
  seededGamification: boolean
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

    runInTransaction: <T>(fn: () => Promise<T>) =>
      db.transaction('rw', db.profiles, db.sessions, db.gamification, fn),
  }
}

export function createInMemoryStorageBackend(): StorageBackend {
  let profiles = new Map<LiftName, LiftProfile>()
  let sessions = new Map<string, WorkoutSession>()
  let gamification = new Map<string, GamificationProfile>()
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

    runInTransaction: async <T>(fn: () => Promise<T>) => {
      const isOuter = transactionDepth === 0
      const profilesBackup = isOuter ? cloneValue(profiles) : null
      const sessionsBackup = isOuter ? cloneValue(sessions) : null
      const gamificationBackup = isOuter ? cloneValue(gamification) : null

      transactionDepth += 1
      try {
        return await fn()
      } catch (error) {
        if (
          isOuter &&
          profilesBackup &&
          sessionsBackup &&
          gamificationBackup
        ) {
          profiles = profilesBackup
          sessions = sessionsBackup
          gamification = gamificationBackup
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

  return cloneValue({
    schemaVersion: raw.schemaVersion,
    exportedAt: raw.exportedAt,
    profiles: raw.profiles,
    sessions: raw.sessions,
    gamification: raw.gamification,
  })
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
        seededProfilesCount: missingProfiles.length,
        seededSessionsCount,
        seededGamification,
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
    const [profiles, sessions, gamification] = await Promise.all([
      backend.getAllProfiles(),
      backend.getAllSessions(),
      backend.getGamification(DEFAULT_GAMIFICATION_ID),
    ])

    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: nowIso,
      profiles,
      sessions,
      gamification: gamification ?? null,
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
