import { useState } from 'react'
import {
  evaluateCycleGoalProgress,
  evaluateLiftTmAdvice,
  recommendAssistanceByEquipment,
  type AssistanceCategory,
  type CoachTmAction,
} from '../domain/coach'
import {
  LIFT_NAMES,
  type CycleGoal,
  type EquipmentInventory,
  type GamificationProfile,
  type LiftName,
  type LiftProfile,
  type WorkoutSession,
} from '../domain/types'

export interface CoachPanelProps {
  activeProfile: LiftProfile
  sessions: WorkoutSession[]
  equipment: EquipmentInventory
  gamification: GamificationProfile | null
  cycleGoal: CycleGoal
  onSaveCycleGoal: (next: CycleGoal) => Promise<void>
}

const ACTION_BADGE_LABELS: Record<CoachTmAction, string> = {
  increase_aggressive: 'Subir fuerte / Recalibrar',
  increase_standard: 'Subida estándar',
  maintain: 'Mantener TM',
  deload_or_reduce: 'Descargar / Reducir',
}

const ASSISTANCE_CATEGORY_META: ReadonlyArray<{
  key: AssistanceCategory
  label: string
}> = [
  { key: 'push', label: 'Empuje' },
  { key: 'pull', label: 'Tracción' },
  { key: 'legs_core', label: 'Piernas / Core' },
]

function buildTargetInputs(
  target1RmByLift: Partial<Record<LiftName, number>>,
): Record<LiftName, string> {
  return {
    Deadlift:
      target1RmByLift.Deadlift !== undefined
        ? String(target1RmByLift.Deadlift)
        : '',
    'Press banca':
      target1RmByLift['Press banca'] !== undefined
        ? String(target1RmByLift['Press banca'])
        : '',
    Sentadilla:
      target1RmByLift.Sentadilla !== undefined
        ? String(target1RmByLift.Sentadilla)
        : '',
    'Press militar':
      target1RmByLift['Press militar'] !== undefined
        ? String(target1RmByLift['Press militar'])
        : '',
  }
}

function formatDeltaKg(deltaKg: number): string {
  const rounded = Number(deltaKg.toFixed(2))
  if (Math.abs(rounded) < 1e-4) {
    return 'Sin cambios'
  }
  return rounded > 0 ? `+${rounded} kg` : `${rounded} kg`
}

export function CoachPanel({
  activeProfile,
  sessions,
  equipment,
  gamification,
  cycleGoal,
  onSaveCycleGoal,
}: CoachPanelProps) {
  const [syncedGoal, setSyncedGoal] = useState(cycleGoal)
  const [isEditingGoal, setIsEditingGoal] = useState(false)
  const [targetSessionsInput, setTargetSessionsInput] = useState(
    String(cycleGoal.targetSessions),
  )
  const [rewardTitleInput, setRewardTitleInput] = useState(
    cycleGoal.rewardTitle,
  )
  const [rewardNotesInput, setRewardNotesInput] = useState(
    cycleGoal.rewardNotes ?? '',
  )
  const [liftTargetInputs, setLiftTargetInputs] = useState<
    Record<LiftName, string>
  >(() => buildTargetInputs(cycleGoal.target1RmByLift))
  const [savingGoal, setSavingGoal] = useState(false)
  const [goalError, setGoalError] = useState<string | null>(null)
  const [goalFeedback, setGoalFeedback] = useState<string | null>(null)

  if (syncedGoal !== cycleGoal) {
    setSyncedGoal(cycleGoal)
    setTargetSessionsInput(String(cycleGoal.targetSessions))
    setRewardTitleInput(cycleGoal.rewardTitle)
    setRewardNotesInput(cycleGoal.rewardNotes ?? '')
    setLiftTargetInputs(buildTargetInputs(cycleGoal.target1RmByLift))
  }

  const cycleProgress = evaluateCycleGoalProgress(
    cycleGoal,
    sessions,
    gamification,
  )
  const tmAdvice = evaluateLiftTmAdvice(activeProfile, sessions)
  const assistanceSuggestions = recommendAssistanceByEquipment(
    activeProfile.lift,
    equipment,
  )

  function handleToggleEditGoal() {
    if (isEditingGoal) {
      setTargetSessionsInput(String(cycleGoal.targetSessions))
      setRewardTitleInput(cycleGoal.rewardTitle)
      setRewardNotesInput(cycleGoal.rewardNotes ?? '')
      setLiftTargetInputs(buildTargetInputs(cycleGoal.target1RmByLift))
      setGoalError(null)
    }
    setGoalFeedback(null)
    setIsEditingGoal((prev) => !prev)
  }

  function handleLiftTargetChange(lift: LiftName, value: string) {
    setLiftTargetInputs((prev) => ({
      ...prev,
      [lift]: value,
    }))
    setGoalError(null)
  }

  async function handleSaveGoal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const parsedSessions = Number.parseInt(targetSessionsInput, 10)
    if (!Number.isFinite(parsedSessions) || parsedSessions < 1) {
      setGoalError('Ingresa una meta de sesiones válida (mínimo 1).')
      return
    }

    const trimmedReward = rewardTitleInput.trim()
    if (!trimmedReward) {
      setGoalError('Define un premio o hito personal para motivar el ciclo.')
      return
    }

    const nextTargets: Partial<Record<LiftName, number>> = {}
    for (const lift of LIFT_NAMES) {
      const raw = liftTargetInputs[lift].trim()
      if (!raw) {
        continue
      }
      const parsed = Number.parseFloat(raw)
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setGoalError(`La meta de 1RM para ${lift} debe ser mayor a 0 kg.`)
        return
      }
      nextTargets[lift] = Math.round(parsed * 100) / 100
    }

    const trimmedNotes = rewardNotesInput.trim()
    const nextGoal: CycleGoal = {
      ...cycleGoal,
      targetSessions: parsedSessions,
      target1RmByLift: nextTargets,
      rewardTitle: trimmedReward,
      rewardNotes: trimmedNotes ? trimmedNotes : undefined,
      updatedAt: new Date().toISOString(),
    }

    setSavingGoal(true)
    setGoalError(null)
    setGoalFeedback(null)
    try {
      await onSaveCycleGoal(nextGoal)
      setIsEditingGoal(false)
      setGoalFeedback('Meta del ciclo guardada en tu dispositivo.')
    } catch (error) {
      setGoalError(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar la meta del ciclo.',
      )
    } finally {
      setSavingGoal(false)
    }
  }

  return (
    <div className="coach-stack">
      <section className="panel" aria-label={`Meta del Ciclo ${cycleProgress.cycle}`}>
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Meta del Ciclo {cycleProgress.cycle}</h2>
            <p className="panel-subtitle">
              Seguimiento de sesiones del ciclo, objetivos de 1RM y premio
              personal.
            </p>
          </div>
          <div className="goal-header-actions">
            <span className="progress-pill">
              {cycleProgress.completedSessions}/{cycleProgress.targetSessions}
            </span>
            <button
              type="button"
              className="secondary-btn goal-edit-btn"
              aria-expanded={isEditingGoal}
              onClick={handleToggleEditGoal}
            >
              {isEditingGoal ? 'Cancelar' : 'Editar meta'}
            </button>
          </div>
        </div>

        <div className="goal-progress-block">
          <div className="goal-progress-meta">
            <span className="goal-progress-label">Sesiones completadas</span>
            <strong className="goal-progress-value">
              {cycleProgress.completedSessions} / {cycleProgress.targetSessions} (
              {cycleProgress.sessionProgressPercent}%)
            </strong>
          </div>
          <div
            className="goal-progress-track"
            role="progressbar"
            aria-label="Avance de sesiones del ciclo"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={cycleProgress.sessionProgressPercent}
            aria-valuetext={`${cycleProgress.completedSessions} de ${cycleProgress.targetSessions} sesiones (${cycleProgress.sessionProgressPercent}%)`}
          >
            <div
              className="goal-progress-fill"
              style={{ width: `${cycleProgress.sessionProgressPercent}%` }}
            />
          </div>
        </div>

        {cycleProgress.isCycleComplete ? (
          <div className="goal-complete-banner" role="status">
            <strong>¡Ciclo {cycleProgress.cycle} completado!</strong>
            <span>
              Alcanzaste tu meta de sesiones. Disfruta tu premio:{' '}
              {cycleProgress.rewardTitle}
            </span>
          </div>
        ) : null}

        <div className="goal-reward-card">
          <span className="goal-reward-label">Premio / hito personal</span>
          <strong className="goal-reward-title">
            {cycleProgress.rewardTitle || 'Sin premio definido'}
          </strong>
          {cycleProgress.rewardNotes ? (
            <p className="goal-reward-notes">{cycleProgress.rewardNotes}</p>
          ) : null}
        </div>

        <div className="goal-targets-section">
          <span className="field-label">Metas de 1RM estimado</span>
          {cycleProgress.liftTargets.length === 0 ? (
            <p className="goal-empty-targets">
              Aún no defines metas de 1RM para este ciclo. Pulsa «Editar meta»
              para añadir objetivos por levantamiento.
            </p>
          ) : (
            <div className="goal-targets-grid">
              {cycleProgress.liftTargets.map((target) => (
                <div
                  key={target.lift}
                  className={`goal-target-card ${target.reached ? 'is-reached' : ''}`}
                >
                  <div className="goal-target-top">
                    <span className="goal-target-lift">{target.lift}</span>
                    <span className="goal-target-badge">
                      {target.reached ? 'Alcanzada' : `${target.progressPercent}%`}
                    </span>
                  </div>
                  <strong className="goal-target-values">
                    {target.currentBest1RmKg > 0
                      ? `${target.currentBest1RmKg} kg`
                      : '—'}{' '}
                    / {target.target1RmKg} kg
                  </strong>
                  <div className="goal-mini-track" aria-hidden="true">
                    <div
                      className="goal-mini-fill"
                      style={{ width: `${target.progressPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {goalFeedback ? (
          <p className="goal-feedback" role="status">
            {goalFeedback}
          </p>
        ) : null}

        {isEditingGoal ? (
          <form
            className="goal-editor-form"
            onSubmit={(event) => void handleSaveGoal(event)}
          >
            <div className="goal-editor-row">
              <label className="inline-field" htmlFor="goal-target-sessions">
                <span>Meta de sesiones del ciclo</span>
                <input
                  id="goal-target-sessions"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={64}
                  step={1}
                  value={targetSessionsInput}
                  onChange={(event) => {
                    setTargetSessionsInput(event.target.value)
                    setGoalError(null)
                  }}
                />
              </label>

              <label className="inline-field" htmlFor="goal-reward-title">
                <span>Premio o hito personal</span>
                <input
                  id="goal-reward-title"
                  type="text"
                  placeholder="Ej. Cena especial o cinturón nuevo"
                  value={rewardTitleInput}
                  onChange={(event) => {
                    setRewardTitleInput(event.target.value)
                    setGoalError(null)
                  }}
                />
              </label>
            </div>

            <label className="inline-field" htmlFor="goal-reward-notes">
              <span>Notas del premio (opcional)</span>
              <input
                id="goal-reward-notes"
                type="text"
                placeholder="Ej. Completar semana 4 de descarga sin saltos"
                value={rewardNotesInput}
                onChange={(event) => setRewardNotesInput(event.target.value)}
              />
            </label>

            <div className="goal-editor-lifts-block">
              <span className="field-label">Metas de 1RM por levantamiento (kg)</span>
              <div className="goal-editor-lifts">
                {LIFT_NAMES.map((lift) => {
                  const inputId = `goal-1rm-${lift.toLowerCase().replace(/\s+/g, '-')}`
                  return (
                    <label key={lift} className="inline-field" htmlFor={inputId}>
                      <span>{lift}</span>
                      <input
                        id={inputId}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step={0.5}
                        placeholder="Opcional"
                        value={liftTargetInputs[lift]}
                        onChange={(event) =>
                          handleLiftTargetChange(lift, event.target.value)
                        }
                      />
                    </label>
                  )
                })}
              </div>
            </div>

            {goalError ? (
              <p className="goal-error" role="alert">
                {goalError}
              </p>
            ) : null}

            <button
              type="submit"
              className="primary-save-btn"
              disabled={savingGoal}
            >
              {savingGoal ? 'Guardando meta...' : 'Guardar meta del ciclo'}
            </button>
          </form>
        ) : null}
      </section>

      <section className="panel" aria-label="Coach 5/3/1 (Offline)">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Coach 5/3/1 (Offline)</h2>
            <p className="panel-subtitle">
              Diagnóstico determinista de Training Max y asistencia para{' '}
              <strong>{activeProfile.lift}</strong>.
            </p>
          </div>
          <span
            className={`coach-action-badge coach-action-${tmAdvice.action}`}
          >
            {ACTION_BADGE_LABELS[tmAdvice.action]}
          </span>
        </div>

        <article className="coach-tm-card">
          <h3 className="coach-tm-title">{tmAdvice.title}</h3>
          <p className="coach-tm-rationale">{tmAdvice.rationale}</p>
          <p className="coach-amrap-summary">{tmAdvice.recentAmrapSummary}</p>

          <div className="coach-tm-metrics">
            <div className="coach-tm-metric">
              <span className="coach-tm-metric-label">TM actual</span>
              <strong className="coach-tm-metric-value">
                {tmAdvice.currentTmKg} kg
              </strong>
            </div>
            <div className="coach-tm-metric">
              <span className="coach-tm-metric-label">TM sugerido</span>
              <strong className="coach-tm-metric-value">
                {tmAdvice.suggestedNextTmKg} kg
              </strong>
            </div>
            <div className="coach-tm-metric">
              <span className="coach-tm-metric-label">Ajuste</span>
              <strong
                className={`coach-tm-delta coach-action-${tmAdvice.action}`}
              >
                {formatDeltaKg(tmAdvice.suggestedDeltaKg)}
              </strong>
            </div>
          </div>
        </article>

        <div className="coach-assistance-section">
          <div className="coach-assistance-head">
            <h3 className="coach-assistance-title">
              Asistencia recomendada según tu equipo
            </h3>
            <p className="panel-subtitle">
              Filtrada estrictamente por tu inventario local para complementar{' '}
              {activeProfile.lift}.
            </p>
          </div>

          <div className="coach-categories">
            {ASSISTANCE_CATEGORY_META.map((category) => {
              const items = assistanceSuggestions.filter(
                (item) => item.category === category.key,
              )
              if (items.length === 0) {
                return null
              }
              return (
                <div key={category.key} className="coach-category-group">
                  <h4 className="coach-category-title">{category.label}</h4>
                  <div className="coach-exercise-list">
                    {items.map((exercise) => (
                      <article key={exercise.id} className="coach-exercise-card">
                        <div className="coach-exercise-head">
                          <strong className="coach-exercise-name">
                            {exercise.name}
                          </strong>
                          <span className="coach-equipment-tag">
                            {exercise.equipmentLabel}
                          </span>
                        </div>
                        <span className="coach-exercise-prescription">
                          {exercise.prescription}
                        </span>
                        <p className="coach-exercise-reason">
                          {exercise.reason}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
