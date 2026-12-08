export const LIFT_NAMES = [
  'Deadlift',
  'Press banca',
  'Sentadilla',
  'Press militar',
] as const

export type LiftName = (typeof LIFT_NAMES)[number]

export type WeekNumber = 1 | 2 | 3 | 4

export type SetCategory = 'warmup' | 'main' | 'fsl'

export interface LiftProfile {
  lift: LiftName
  rm_kg: number
  tm_kg: number
  incrementKg: number
  currentCycle: number
  currentWeek: WeekNumber
  updatedAt: string
}

export interface PrescribedSet {
  id: string
  category: SetCategory
  setNumber: number
  percentage: number
  targetWeightKg: number
  targetReps: number
  isAmrap: boolean
}

export interface CompletedSetEntry {
  setId: string
  category: SetCategory
  setNumber: number
  percentage: number
  weightKg: number
  targetReps: number
  completedReps: number
  completed: boolean
  isAmrap: boolean
}

export interface AssistanceSetLog {
  setNumber: number
  completed: boolean
  reps?: number
  durationSec?: number
  weightKg?: number
}

export interface AssistanceExerciseLog {
  id: string
  name: string
  mode: 'reps' | 'isometric'
  isBodyweight?: boolean
  isOptional?: boolean
  targetSets: number
  targetRepsOrSec: number
  targetWeightKg?: number
  sets: AssistanceSetLog[]
  notes?: string
}

export const SESSION_BLOCK_KEYS = [
  'warmup',
  'main',
  'fsl',
  'assistance',
  'cooldown',
] as const

export type SessionBlockKey = (typeof SESSION_BLOCK_KEYS)[number]

export type BlockDurationsSec = Partial<Record<SessionBlockKey, number>>

export interface WorkoutSession {
  id: string
  date: string
  lift: LiftName
  cycle: number
  week: WeekNumber
  rm_kg: number
  tm_kg: number
  warmupSets: CompletedSetEntry[]
  mainSets: CompletedSetEntry[]
  fslSets: CompletedSetEntry[]
  topSetReps: number
  estimated1RmKg: number
  assistance: AssistanceExerciseLog[]
  cooldownDone: boolean
  cooldownNotes?: string
  notes?: string
  durationSec?: number
  blockDurationsSec?: BlockDurationsSec
  xpEarned: number
  createdAt: string
}

export type BadgeId =
  | 'first_session'
  | 'amrap_crusher'
  | 'full_fsl'
  | 'assistance_hero'
  | 'streak_3'
  | 'streak_7'
  | 'deload_master'
  | 'cycle_complete'

export interface Badge {
  id: BadgeId
  name: string
  description: string
  unlockedAt?: string
}

export interface GamificationProfile {
  id: string
  totalXp: number
  level: number
  currentStreak: number
  longestStreak: number
  sessionsCompleted: number
  lastSessionDate?: string
  bestEstimated1RmKg: Partial<Record<LiftName, number>>
  unlockedBadges: Badge[]
  updatedAt: string
}

export interface PlatePair {
  weightKg: number
  pairs: number
}

export interface EquipmentInventory {
  id: string
  barWeightKg: number
  platePairs: PlatePair[]
  hasDumbbells: boolean
  hasBands: boolean
  hasBench: boolean
  hasRack: boolean
  hasPullupBar: boolean
  updatedAt: string
}

export interface PlateLoadoutResult {
  targetWeightKg: number
  achievedWeightKg: number
  barWeightKg: number
  perSidePlates: PlatePair[]
  deltaKg: number
  isExact: boolean
  belowBarWeight: boolean
}

export interface RecalibrationResult {
  estimated1RmKg: number
  suggestedTmKg: number
  tmRatio: number
}

export interface CycleGoal {
  id: string
  cycle: number
  targetSessions: number
  target1RmByLift: Partial<Record<LiftName, number>>
  rewardTitle: string
  rewardNotes?: string
  updatedAt: string
}

export const APP_THEMES = ['vader', 'classic'] as const

export type AppTheme = (typeof APP_THEMES)[number]

export interface AppPreferences {
  id: string
  theme: AppTheme
  defaultRestSec: number
  soundEnabled: boolean
  vibrationEnabled: boolean
  updatedAt: string
}

export interface BackupSnapshot {
  schemaVersion: number
  exportedAt: string
  profiles: LiftProfile[]
  sessions: WorkoutSession[]
  gamification: GamificationProfile | null
  equipment?: EquipmentInventory | null
  cycleGoals?: CycleGoal[]
  preferences?: AppPreferences | null
}
