import {
  BADGE_CATALOG,
  TM_RECALIBRATION_MIN_REPS,
  XP_PER_LEVEL,
  calculateLevelFromXp,
  shouldSuggestTmRecalibration,
} from '../domain/rules'
import {
  LIFT_NAMES,
  type Badge,
  type BadgeId,
  type GamificationProfile,
  type LiftName,
} from '../domain/types'
import type { SessionDraft } from './session-draft'

export interface XpLevelProgress {
  level: number
  rankTitle: string
  totalXp: number
  xpIntoLevel: number
  xpPerLevel: number
  xpToNextLevel: number
  progressPercent: number
}

export interface BadgeViewItem {
  id: BadgeId
  name: string
  description: string
  unlocked: boolean
  unlockedAt?: string
}

export interface LiftOneRmSummary {
  lift: LiftName
  bestEstimated1RmKg: number | null
}

export interface TmRecalibrationAlert {
  shouldSuggest: boolean
  thresholdReps: number | null
  achievedReps: number
}

const BADGE_IDS: readonly BadgeId[] = [
  'first_session',
  'amrap_crusher',
  'full_fsl',
  'assistance_hero',
  'streak_3',
  'streak_7',
  'deload_master',
  'cycle_complete',
]

export function getForceRankTitle(level: number): string {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1
  if (safeLevel >= 11) return 'Señor Oscuro'
  if (safeLevel >= 8) return 'Maestro'
  if (safeLevel >= 5) return 'Caballero'
  if (safeLevel >= 3) return 'Aprendiz'
  return 'Iniciado'
}

export function buildXpLevelProgress(totalXp: number): XpLevelProgress {
  const safeXp = Number.isFinite(totalXp) && totalXp > 0 ? Math.floor(totalXp) : 0
  const level = calculateLevelFromXp(safeXp)
  const xpIntoLevel = safeXp % XP_PER_LEVEL
  const xpToNextLevel = XP_PER_LEVEL - xpIntoLevel
  const progressPercent = Math.floor((xpIntoLevel / XP_PER_LEVEL) * 100)

  return {
    level,
    rankTitle: getForceRankTitle(level),
    totalXp: safeXp,
    xpIntoLevel,
    xpPerLevel: XP_PER_LEVEL,
    xpToNextLevel,
    progressPercent,
  }
}

export function buildBadgeGallery(unlockedBadges: Badge[]): BadgeViewItem[] {
  const unlockedMap = new Map<BadgeId, Badge>()
  for (const badge of unlockedBadges) {
    unlockedMap.set(badge.id, badge)
  }

  return BADGE_IDS.map((badgeId) => {
    const unlocked = unlockedMap.get(badgeId)
    const meta = BADGE_CATALOG[badgeId]
    return {
      id: badgeId,
      name: meta.name,
      description: meta.description,
      unlocked: Boolean(unlocked),
      unlockedAt: unlocked?.unlockedAt,
    }
  })
}

export function buildLiftOneRmSummaries(
  gamification: GamificationProfile | null,
): LiftOneRmSummary[] {
  return LIFT_NAMES.map((lift) => {
    const raw = gamification?.bestEstimated1RmKg[lift]
    const bestEstimated1RmKg =
      typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null
    return { lift, bestEstimated1RmKg }
  })
}

export function getTmRecalibrationAlert(
  draft: SessionDraft,
): TmRecalibrationAlert {
  const thresholdReps = TM_RECALIBRATION_MIN_REPS[draft.week]
  const amrapSet = draft.mainSets.find((set) => set.isAmrap)

  if (!amrapSet || !amrapSet.completed) {
    return {
      shouldSuggest: false,
      thresholdReps,
      achievedReps: 0,
    }
  }

  const achievedReps = Math.max(draft.topSetReps, amrapSet.completedReps)
  return {
    shouldSuggest: shouldSuggestTmRecalibration(draft.week, achievedReps),
    thresholdReps,
    achievedReps,
  }
}
