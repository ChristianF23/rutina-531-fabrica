import { describe, expect, it } from 'vitest'
import {
  buildSessionPrescription,
  calculateLevelFromXp,
  calculateSessionXp,
  estimateEpley1Rm,
} from '../domain/rules'
import {
  LIFT_NAMES,
  type CompletedSetEntry,
  type PrescribedSet,
  type WorkoutSession,
} from '../domain/types'
import {
  BACKUP_SCHEMA_VERSION,
  BackupValidationError,
  createInMemoryStorageBackend,
  createStorageRepository,
  type StorageBackend,
} from './db'
import {
  createAssistanceTemplate,
  createSampleSessions,
  DEFAULT_GAMIFICATION_ID,
} from './seed-routine'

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

function makeTestSession(
  overrides: Partial<WorkoutSession> = {},
): WorkoutSession {
  const week = overrides.week ?? 3
  const tmKg = overrides.tm_kg ?? 18
  const prescription = buildSessionPrescription(tmKg, week, {
    incrementKg: 0.5,
  })
  const topSetReps = overrides.topSetReps ?? 7

  return {
    id: overrides.id ?? 'test-session-1',
    date: overrides.date ?? '2026-12-08',
    lift: overrides.lift ?? 'Deadlift',
    cycle: overrides.cycle ?? 1,
    week,
    rm_kg: overrides.rm_kg ?? 20,
    tm_kg: tmKg,
    warmupSets: overrides.warmupSets ?? toCompletedSets(prescription.warmup),
    mainSets:
      overrides.mainSets ?? toCompletedSets(prescription.main, topSetReps),
    fslSets: overrides.fslSets ?? toCompletedSets(prescription.fsl),
    topSetReps,
    estimated1RmKg: overrides.estimated1RmKg ?? 0,
    assistance:
      overrides.assistance ??
      createAssistanceTemplate(overrides.lift ?? 'Deadlift', true),
    cooldownDone: overrides.cooldownDone ?? true,
    cooldownNotes: overrides.cooldownNotes ?? 'Estiramientos suaves 5 min.',
    notes: overrides.notes ?? 'Sesión ligera de control técnico.',
    durationSec: overrides.durationSec,
    blockDurationsSec: overrides.blockDurationsSec,
    xpEarned: overrides.xpEarned ?? 0,
    createdAt: overrides.createdAt ?? '2026-12-08T10:00:00.000Z',
  }
}

describe('seed-routine and idempotent ensureSeedData', () => {
  it('seeds all 4 lift profiles and initial gamification state idempotently without overwriting edits', async () => {
    const repo = createStorageRepository(createInMemoryStorageBackend())

    const firstSeed = await repo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
    })

    expect(firstSeed.seededProfilesCount).toBe(4)
    expect(firstSeed.seededGamification).toBe(true)
    expect(firstSeed.seededSessionsCount).toBe(0)
    expect(firstSeed.profiles.map((p) => p.lift).sort()).toEqual(
      [...LIFT_NAMES].sort(),
    )

    const deadliftProfile = await repo.getProfile('Deadlift')
    const benchProfile = await repo.getProfile('Press banca')
    expect(deadliftProfile).toMatchObject({
      lift: 'Deadlift',
      rm_kg: 32,
      tm_kg: 29,
      currentCycle: 1,
      currentWeek: 1,
    })
    expect(benchProfile).toMatchObject({
      lift: 'Press banca',
      rm_kg: 36.5,
      tm_kg: 33,
      currentCycle: 1,
      currentWeek: 1,
    })

    expect(firstSeed.gamification).toMatchObject({
      id: DEFAULT_GAMIFICATION_ID,
      totalXp: 0,
      level: 1,
      currentStreak: 0,
      longestStreak: 0,
      sessionsCompleted: 0,
      unlockedBadges: [],
    })

    // Simulate user updating Deadlift TM before calling ensureSeedData again
    await repo.saveProfile({
      ...deadliftProfile!,
      tm_kg: 22.5,
      updatedAt: '2026-12-09T10:00:00.000Z',
    })

    const secondSeed = await repo.ensureSeedData({
      nowIso: '2026-12-10T09:00:00.000Z',
    })

    expect(secondSeed.seededProfilesCount).toBe(0)
    expect(secondSeed.seededGamification).toBe(false)
    expect(secondSeed.profiles).toHaveLength(4)
    expect((await repo.getProfile('Deadlift'))?.tm_kg).toBe(22.5)
  })

  it('provides realistic Rutina_531 sample sessions for Deadlift and Press banca and seeds them idempotently', async () => {
    const samples = createSampleSessions('2026-12-08T09:00:00.000Z')
    expect(samples).toHaveLength(2)

    const [deadlift, bench] = samples
    expect(deadlift.lift).toBe('Deadlift')
    expect(bench.lift).toBe('Press banca')

    for (const session of samples) {
      expect(session.cycle).toBe(1)
      expect(session.week).toBe(3)
      expect(session.tm_kg).toBe(18)
      expect(session.warmupSets).toHaveLength(3)
      expect(session.mainSets).toHaveLength(3)
      expect(session.mainSets[2].isAmrap).toBe(true)
      expect(session.fslSets).toHaveLength(5)
      expect(session.cooldownDone).toBe(true)
      expect(session.notes?.toLowerCase()).toContain('peso ligero')
      expect(session.assistance.some((a) => a.isBodyweight)).toBe(true)
      expect(session.assistance.some((a) => a.mode === 'isometric')).toBe(true)
      expect(session.assistance.some((a) => a.isOptional)).toBe(true)
    }

    const repo = createStorageRepository(createInMemoryStorageBackend())
    const seeded = await repo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
      includeSampleSessions: true,
    })

    expect(seeded.seededSessionsCount).toBe(2)
    expect(seeded.gamification.sessionsCompleted).toBe(2)
    expect(seeded.gamification.totalXp).toBeGreaterThan(0)
    expect(seeded.gamification.bestEstimated1RmKg.Deadlift).toBe(
      estimateEpley1Rm(17, 8),
    )
    expect(seeded.gamification.bestEstimated1RmKg['Press banca']).toBe(
      estimateEpley1Rm(17, 7),
    )

    // Calling again should not duplicate sample sessions
    const secondRun = await repo.ensureSeedData({
      nowIso: '2026-12-09T09:00:00.000Z',
      includeSampleSessions: true,
    })
    expect(secondRun.seededSessionsCount).toBe(0)
    expect(await repo.getSessions()).toHaveLength(2)
  })
})

describe('saveWorkoutSession and gamification updates', () => {
  it('computes XP and 1RM with domain rules and updates level, streaks, best 1RM and badges', async () => {
    const repo = createStorageRepository(createInMemoryStorageBackend())
    await repo.ensureSeedData({ nowIso: '2026-12-01T08:00:00.000Z' })

    const s1 = makeTestSession({
      id: 's1',
      date: '2026-12-01',
      lift: 'Deadlift',
      week: 3,
      tm_kg: 18,
      topSetReps: 8, // 17kg x 8 => 21.53kg 1RM, >=6 triggers amrap_crusher
      createdAt: '2026-12-01T18:00:00.000Z',
    })

    const r1 = await repo.saveWorkoutSession(s1, {
      nowIso: '2026-12-01T18:05:00.000Z',
    })

    const expectedS1Xp = calculateSessionXp(s1)
    expect(r1.session.xpEarned).toBe(expectedS1Xp)
    expect(r1.session.estimated1RmKg).toBe(estimateEpley1Rm(17, 8))
    expect(r1.gamification.totalXp).toBe(expectedS1Xp)
    expect(r1.gamification.level).toBe(calculateLevelFromXp(expectedS1Xp))
    expect(r1.gamification.currentStreak).toBe(1)
    expect(r1.gamification.longestStreak).toBe(1)
    expect(r1.gamification.sessionsCompleted).toBe(1)
    expect(r1.gamification.lastSessionDate).toBe('2026-12-01')
    expect(r1.gamification.bestEstimated1RmKg.Deadlift).toBe(
      estimateEpley1Rm(17, 8),
    )
    expect(r1.gamification.unlockedBadges.map((b) => b.id)).toEqual([
      'first_session',
      'amrap_crusher',
      'full_fsl',
      'assistance_hero',
    ])

    const s2 = makeTestSession({
      id: 's2',
      date: '2026-12-03',
      lift: 'Press banca',
      week: 3,
      tm_kg: 18,
      topSetReps: 6,
      createdAt: '2026-12-03T18:00:00.000Z',
    })
    const r2 = await repo.saveWorkoutSession(s2, {
      nowIso: '2026-12-03T18:05:00.000Z',
    })
    expect(r2.gamification.currentStreak).toBe(2)

    const s3 = makeTestSession({
      id: 's3',
      date: '2026-12-05',
      lift: 'Deadlift',
      week: 3,
      tm_kg: 18,
      topSetReps: 10, // higher 1RM for Deadlift: 17kg x 10 => 22.67
      createdAt: '2026-12-05T18:00:00.000Z',
    })
    const r3 = await repo.saveWorkoutSession(s3, {
      nowIso: '2026-12-05T18:05:00.000Z',
    })

    const expectedTotalXp =
      r1.session.xpEarned + r2.session.xpEarned + r3.session.xpEarned
    expect(r3.gamification.totalXp).toBe(expectedTotalXp)
    expect(r3.gamification.level).toBe(calculateLevelFromXp(expectedTotalXp))
    expect(r3.gamification.level).toBeGreaterThan(1)
    expect(r3.gamification.currentStreak).toBe(3)
    expect(r3.gamification.longestStreak).toBe(3)
    expect(r3.gamification.sessionsCompleted).toBe(3)
    expect(r3.gamification.lastSessionDate).toBe('2026-12-05')
    expect(r3.gamification.bestEstimated1RmKg).toEqual({
      Deadlift: estimateEpley1Rm(17, 10),
      'Press banca': estimateEpley1Rm(17, 6),
    })
    expect(r3.gamification.unlockedBadges.map((b) => b.id)).toContain('streak_3')

    // Re-saving an existing session ID updates instead of double-counting
    const r3Updated = await repo.saveWorkoutSession(
      { ...s3, notes: 'Nota editada' },
      { nowIso: '2026-12-05T18:10:00.000Z' },
    )
    expect(r3Updated.gamification.sessionsCompleted).toBe(3)
    expect(r3Updated.gamification.totalXp).toBe(expectedTotalXp)

    // Saving a session after a long gap resets currentStreak but keeps longestStreak and streak_3 badge
    const s4 = makeTestSession({
      id: 's4',
      date: '2026-12-20',
      lift: 'Sentadilla',
      week: 1,
      tm_kg: 21.5,
      topSetReps: 5,
      createdAt: '2026-12-20T18:00:00.000Z',
    })
    const r4 = await repo.saveWorkoutSession(s4, {
      nowIso: '2026-12-20T18:05:00.000Z',
    })
    expect(r4.gamification.currentStreak).toBe(1)
    expect(r4.gamification.longestStreak).toBe(3)
    expect(r4.gamification.lastSessionDate).toBe('2026-12-20')
    expect(r4.gamification.unlockedBadges.map((b) => b.id)).toContain('streak_3')
  })
})

describe('BackupSnapshot JSON export and import', () => {
  it('exports and imports a full BackupSnapshot JSON atomically', async () => {
    const sourceRepo = createStorageRepository(createInMemoryStorageBackend())
    await sourceRepo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
      includeSampleSessions: true,
    })

    const exportedJson = await sourceRepo.exportBackupJson(
      '2026-12-08T12:00:00.000Z',
    )
    const parsed = JSON.parse(exportedJson)
    expect(parsed.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
    expect(parsed.exportedAt).toBe('2026-12-08T12:00:00.000Z')
    expect(parsed.profiles).toHaveLength(4)
    expect(parsed.sessions).toHaveLength(2)
    expect(parsed.gamification?.sessionsCompleted).toBe(2)

    // Import into a target repository that has different existing state
    const targetRepo = createStorageRepository(createInMemoryStorageBackend())
    await targetRepo.ensureSeedData({ nowIso: '2026-12-01T08:00:00.000Z' })
    await targetRepo.saveWorkoutSession(
      makeTestSession({ id: 'temporary-session', date: '2026-12-01' }),
    )

    const restored = await targetRepo.importBackupJson(exportedJson)
    expect(restored.sessions.map((s) => s.id)).toEqual([
      'seed-deadlift-c1-w3',
      'seed-press-banca-c1-w3',
    ])

    const targetSessions = await targetRepo.getSessions()
    const targetProfiles = await targetRepo.getProfiles()
    const targetGamification = await targetRepo.getGamificationProfile()

    expect(targetSessions).toHaveLength(2)
    expect(targetSessions.some((s) => s.id === 'temporary-session')).toBe(false)
    expect(targetProfiles).toHaveLength(4)
    expect(targetGamification?.sessionsCompleted).toBe(2)
    expect(targetGamification?.bestEstimated1RmKg.Deadlift).toBe(
      estimateEpley1Rm(17, 8),
    )
  })

  it('rejects malformed JSON and invalid snapshot structures without mutating stored data', async () => {
    const repo = createStorageRepository(createInMemoryStorageBackend())
    await repo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
      includeSampleSessions: true,
    })

    await expect(repo.importBackupJson('{invalid-json')).rejects.toThrow(
      BackupValidationError,
    )

    await expect(
      repo.importBackupJson(
        JSON.stringify({
          schemaVersion: 99,
          exportedAt: '2026-12-08T12:00:00.000Z',
          profiles: [],
          sessions: [],
          gamification: null,
        }),
      ),
    ).rejects.toThrow(BackupValidationError)

    await expect(
      repo.importBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          exportedAt: '2026-12-08T12:00:00.000Z',
          profiles: [
            {
              lift: 'Curl desconocido',
              rm_kg: 20,
              tm_kg: 18,
              incrementKg: 0.5,
              currentCycle: 1,
              currentWeek: 3,
              updatedAt: '2026-12-08T09:00:00.000Z',
            },
          ],
          sessions: [],
          gamification: null,
        }),
      ),
    ).rejects.toThrow(BackupValidationError)

    // Existing data remains completely intact
    expect(await repo.getProfiles()).toHaveLength(4)
    expect(await repo.getSessions()).toHaveLength(2)
    expect((await repo.getGamificationProfile())?.sessionsCompleted).toBe(2)
  })

  it('rolls back cleanly if a failure occurs mid-transaction during restore', async () => {
    const baseBackend = createInMemoryStorageBackend()
    let shouldFailSessionsWrite = false

    const flakyBackend: StorageBackend = {
      ...baseBackend,
      bulkPutSessions: async (sessions) => {
        if (shouldFailSessionsWrite) {
          throw new Error('Simulated disk error')
        }
        await baseBackend.bulkPutSessions(sessions)
      },
    }

    const repo = createStorageRepository(flakyBackend)
    await repo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
      includeSampleSessions: true,
    })
    const validBackupJson = await repo.exportBackupJson(
      '2026-12-08T12:00:00.000Z',
    )

    shouldFailSessionsWrite = true
    await expect(repo.importBackupJson(validBackupJson)).rejects.toThrow(
      'Simulated disk error',
    )

    // Rollback preserved all previous data
    expect(await repo.getProfiles()).toHaveLength(4)
    expect(await repo.getSessions()).toHaveLength(2)
    expect((await repo.getGamificationProfile())?.sessionsCompleted).toBe(2)
  })
})

describe('V2 data model: equipment, cycle goals, preferences, timing and v1 backup compatibility', () => {
  it('seeds equipment, cycle goal and preferences idempotently without overwriting edits', async () => {
    const repo = createStorageRepository(createInMemoryStorageBackend())
    const first = await repo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
    })

    expect(first.seededEquipment).toBe(true)
    expect(first.seededCycleGoalsCount).toBe(1)
    expect(first.seededPreferences).toBe(true)
    expect(first.equipment.barWeightKg).toBe(10)
    expect(first.cycleGoals[0]?.targetSessions).toBe(16)
    expect(first.preferences.theme).toBe('vader')

    await repo.saveEquipment({
      ...first.equipment,
      barWeightKg: 20,
      hasRack: true,
      updatedAt: '2026-12-09T10:00:00.000Z',
    })
    await repo.savePreferences({
      ...first.preferences,
      theme: 'classic',
      defaultRestSec: 120,
      updatedAt: '2026-12-09T10:00:00.000Z',
    })
    await repo.saveCycleGoal({
      ...first.cycleGoals[0],
      rewardTitle: 'Comprar cinturón de levantamiento',
      updatedAt: '2026-12-09T10:00:00.000Z',
    })

    const second = await repo.ensureSeedData({
      nowIso: '2026-12-10T09:00:00.000Z',
    })
    expect(second.seededEquipment).toBe(false)
    expect(second.seededCycleGoalsCount).toBe(0)
    expect(second.seededPreferences).toBe(false)
    expect((await repo.getEquipment())?.barWeightKg).toBe(20)
    expect((await repo.getEquipment())?.hasRack).toBe(true)
    expect((await repo.getPreferences())?.theme).toBe('classic')
    expect((await repo.getCycleGoal(1))?.rewardTitle).toBe(
      'Comprar cinturón de levantamiento',
    )
  })

  it('persists session durationSec/blockDurationsSec and round-trips v2 backup snapshots', async () => {
    const sourceRepo = createStorageRepository(createInMemoryStorageBackend())
    const seeded = await sourceRepo.ensureSeedData({
      nowIso: '2026-12-08T09:00:00.000Z',
    })

    await sourceRepo.saveEquipment({
      ...seeded.equipment,
      barWeightKg: 15,
      platePairs: [{ weightKg: 5, pairs: 3 }],
      updatedAt: '2026-12-08T10:00:00.000Z',
    })
    await sourceRepo.savePreferences({
      ...seeded.preferences,
      theme: 'vader',
      defaultRestSec: 60,
      soundEnabled: false,
      updatedAt: '2026-12-08T10:00:00.000Z',
    })
    await sourceRepo.saveWorkoutSession(
      makeTestSession({
        id: 'timed-session',
        durationSec: 2740,
        blockDurationsSec: {
          warmup: 320,
          main: 780,
          fsl: 640,
          assistance: 820,
          cooldown: 180,
        },
      }),
      { nowIso: '2026-12-08T11:00:00.000Z' },
    )

    const exportedJson = await sourceRepo.exportBackupJson(
      '2026-12-08T12:00:00.000Z',
    )
    const parsed = JSON.parse(exportedJson)
    expect(parsed.schemaVersion).toBe(2)
    expect(parsed.equipment.barWeightKg).toBe(15)
    expect(parsed.preferences.defaultRestSec).toBe(60)
    expect(parsed.cycleGoals).toHaveLength(1)

    const targetRepo = createStorageRepository(createInMemoryStorageBackend())
    await targetRepo.importBackupJson(exportedJson)

    const restoredSession = await targetRepo.getSession('timed-session')
    expect(restoredSession?.durationSec).toBe(2740)
    expect(restoredSession?.blockDurationsSec?.main).toBe(780)
    expect((await targetRepo.getEquipment())?.barWeightKg).toBe(15)
    expect((await targetRepo.getPreferences())?.soundEnabled).toBe(false)
    expect(await targetRepo.getCycleGoals()).toHaveLength(1)
  })

  it('imports legacy v1 backups without V2 fields and ensures V2 defaults exist', async () => {
    const legacyV1Snapshot = {
      schemaVersion: 1,
      exportedAt: '2026-12-05T12:00:00.000Z',
      profiles: [
        {
          lift: 'Deadlift',
          rm_kg: 30,
          tm_kg: 27,
          incrementKg: 0.5,
          currentCycle: 1,
          currentWeek: 2,
          updatedAt: '2026-12-05T10:00:00.000Z',
        },
      ],
      sessions: [makeTestSession({ id: 'legacy-s1', date: '2026-12-05' })],
      gamification: null,
    }

    const repo = createStorageRepository(createInMemoryStorageBackend())
    const imported = await repo.importBackupJson(
      JSON.stringify(legacyV1Snapshot),
    )

    expect(imported.schemaVersion).toBe(1)
    expect((await repo.getProfile('Deadlift'))?.tm_kg).toBe(27)
    expect(await repo.getSessions()).toHaveLength(1)
    expect((await repo.getEquipment())?.barWeightKg).toBe(10)
    expect((await repo.getPreferences())?.theme).toBe('vader')
    expect(await repo.getCycleGoals()).toHaveLength(1)
  })

  it('rejects invalid V2 fields in backup snapshots without mutating stored state', async () => {
    const repo = createStorageRepository(createInMemoryStorageBackend())
    await repo.ensureSeedData({ nowIso: '2026-12-08T09:00:00.000Z' })

    // Invalid theme
    await expect(
      repo.importBackupJson(
        JSON.stringify({
          schemaVersion: 2,
          exportedAt: '2026-12-08T12:00:00.000Z',
          profiles: [],
          sessions: [],
          gamification: null,
          preferences: {
            id: 'default',
            theme: 'neon-pink',
            defaultRestSec: 90,
            soundEnabled: true,
            vibrationEnabled: true,
            updatedAt: '2026-12-08T12:00:00.000Z',
          },
        }),
      ),
    ).rejects.toThrow(BackupValidationError)

    // Invalid negative durationSec on session
    await expect(
      repo.importBackupJson(
        JSON.stringify({
          schemaVersion: 2,
          exportedAt: '2026-12-08T12:00:00.000Z',
          profiles: [],
          sessions: [makeTestSession({ id: 'bad-time', durationSec: -10 })],
          gamification: null,
        }),
      ),
    ).rejects.toThrow(BackupValidationError)

    // Existing seeded data remains intact
    expect(await repo.getProfiles()).toHaveLength(4)
    expect((await repo.getPreferences())?.theme).toBe('vader')
  })
})
