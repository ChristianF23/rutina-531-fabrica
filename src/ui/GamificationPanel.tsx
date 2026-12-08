import type { GamificationProfile, LiftName } from '../domain/types'
import {
  buildBadgeGallery,
  buildLiftOneRmSummaries,
  buildXpLevelProgress,
} from './gamification-view'

export interface GamificationPanelProps {
  gamification: GamificationProfile | null
  activeLift: LiftName
  liveEstimated1RmKg: number
}

function formatShortDate(iso?: string): string {
  if (!iso) return '—'
  const datePart = iso.slice(0, 10)
  return datePart
}

export function GamificationPanel({
  gamification,
  activeLift,
  liveEstimated1RmKg,
}: GamificationPanelProps) {
  const xpProgress = buildXpLevelProgress(gamification?.totalXp ?? 0)
  const badges = buildBadgeGallery(gamification?.unlockedBadges ?? [])
  const unlockedCount = badges.filter((badge) => badge.unlocked).length
  const oneRmSummaries = buildLiftOneRmSummaries(gamification)

  return (
    <div className="progress-stack">
      <section className="panel" aria-label="Nivel y experiencia">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              Nivel {xpProgress.level} · {xpProgress.rankTitle}
            </h2>
            <p className="panel-subtitle">
              {xpProgress.totalXp} XP totales · faltan {xpProgress.xpToNextLevel}{' '}
              XP para nivel {xpProgress.level + 1}
            </p>
          </div>
          <span className="progress-pill">
            {xpProgress.xpIntoLevel}/{xpProgress.xpPerLevel} XP
          </span>
        </div>

        <div
          className="xp-bar-track"
          role="progressbar"
          aria-label="Progreso de experiencia hacia el siguiente nivel"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={xpProgress.progressPercent}
          aria-valuetext={`${xpProgress.xpIntoLevel} de ${xpProgress.xpPerLevel} XP (${xpProgress.progressPercent}%)`}
        >
          <div
            className="xp-bar-fill"
            style={{ width: `${xpProgress.progressPercent}%` }}
          />
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Racha actual</span>
            <strong className="stat-value">
              {gamification?.currentStreak ?? 0}
            </strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Mejor racha</span>
            <strong className="stat-value">
              {gamification?.longestStreak ?? 0}
            </strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Sesiones</span>
            <strong className="stat-value">
              {gamification?.sessionsCompleted ?? 0}
            </strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Última sesión</span>
            <strong className="stat-value stat-date">
              {formatShortDate(gamification?.lastSessionDate)}
            </strong>
          </div>
        </div>
      </section>

      <section className="panel" aria-label="Estimación de 1RM por levantamiento">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Estimación de 1RM (Epley)</h2>
            <p className="panel-subtitle">
              Mejor marca estimada histórica por levantamiento.
            </p>
          </div>
        </div>

        <div className="onerm-grid">
          {oneRmSummaries.map((item) => {
            const isActive = item.lift === activeLift
            return (
              <div
                key={item.lift}
                className={`onerm-card ${isActive ? 'is-active' : ''}`}
              >
                <span className="onerm-lift">{item.lift}</span>
                <strong className="onerm-value">
                  {item.bestEstimated1RmKg !== null
                    ? `${item.bestEstimated1RmKg} kg`
                    : 'Sin registro'}
                </strong>
                {isActive && liveEstimated1RmKg > 0 ? (
                  <span className="onerm-live">
                    Sesión actual: {liveEstimated1RmKg} kg
                  </span>
                ) : null}
              </div>
            )
          })}
        </div>
      </section>

      <section className="panel" aria-label="Insignias">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Insignias</h2>
            <p className="panel-subtitle">
              Desbloquea logros manteniendo constancia y técnica 5/3/1.
            </p>
          </div>
          <span className="progress-pill">
            {unlockedCount}/{badges.length}
          </span>
        </div>

        <div className="badge-grid">
          {badges.map((badge) => (
            <article
              key={badge.id}
              className={`badge-card ${badge.unlocked ? 'is-unlocked' : 'is-locked'}`}
            >
              <div className="badge-card-top">
                <strong className="badge-name">{badge.name}</strong>
                <span className="badge-state">
                  {badge.unlocked ? 'Desbloqueada' : 'Pendiente'}
                </span>
              </div>
              <p className="badge-desc">{badge.description}</p>
              {badge.unlocked && badge.unlockedAt ? (
                <span className="badge-date">
                  Lograda: {formatShortDate(badge.unlockedAt)}
                </span>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
