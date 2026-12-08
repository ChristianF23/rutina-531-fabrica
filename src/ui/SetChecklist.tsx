import type {
  CompletedSetEntry,
  EquipmentInventory,
  SetCategory,
} from '../domain/types'
import { formatPlateLoadoutSummary } from './equipment-view'

export interface SetChecklistProps {
  title: string
  subtitle?: string
  category: SetCategory
  sets: CompletedSetEntry[]
  amrapReps?: number
  equipment?: EquipmentInventory | null
  onToggleSet: (category: SetCategory, setId: string) => void
  onChangeAmrapReps?: (reps: number) => void
}

function formatWeight(weightKg: number): string {
  return `${weightKg} kg`
}

export function SetChecklist({
  title,
  subtitle,
  category,
  sets,
  amrapReps = 0,
  equipment,
  onToggleSet,
  onChangeAmrapReps,
}: SetChecklistProps) {
  if (sets.length === 0) {
    return null
  }

  const completedCount = sets.filter((set) => set.completed).length

  return (
    <section className="panel" aria-label={title}>
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{title}</h2>
          {subtitle ? <p className="panel-subtitle">{subtitle}</p> : null}
        </div>
        <span className="progress-pill">
          {completedCount}/{sets.length}
        </span>
      </div>

      <div className="set-list">
        {sets.map((set) => {
          const pctLabel = `${Math.round(set.percentage * 100)}%`
          const repsLabel = set.isAmrap
            ? `${set.targetReps}+ reps`
            : `${set.targetReps} reps`
          const plateSummary = equipment
            ? formatPlateLoadoutSummary(set.weightKg, equipment)
            : null

          return (
            <div
              key={set.setId}
              className={`set-row ${set.completed ? 'is-completed' : ''} ${set.isAmrap ? 'is-amrap' : ''}`}
            >
              <button
                type="button"
                className="set-toggle-btn"
                aria-pressed={set.completed}
                onClick={() => onToggleSet(category, set.setId)}
              >
                <span className="check-circle" aria-hidden="true">
                  {set.completed ? '✓' : set.setNumber}
                </span>
                <span className="set-info">
                  <span className="set-weight">{formatWeight(set.weightKg)}</span>
                  <span className="set-meta">
                    {pctLabel} · {repsLabel}
                    {set.isAmrap ? ' · AMRAP' : ''}
                  </span>
                  {plateSummary ? (
                    <span
                      className={`set-plates ${!plateSummary.isExact ? 'is-approx' : ''}`}
                    >
                      {plateSummary.text}
                    </span>
                  ) : null}
                </span>
                <span className="set-status-text">
                  {set.completed ? 'Listo' : 'Marcar'}
                </span>
              </button>

              {set.isAmrap && onChangeAmrapReps ? (
                <div className="amrap-controls" aria-label="Repeticiones AMRAP">
                  <span className="amrap-label">Reps logradas:</span>
                  <div className="stepper">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Restar repetición AMRAP"
                      onClick={() =>
                        onChangeAmrapReps(Math.max(0, amrapReps - 1))
                      }
                    >
                      −
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={99}
                      className="stepper-input"
                      aria-label="Repeticiones AMRAP"
                      value={amrapReps}
                      onChange={(event) => {
                        const parsed = Number.parseInt(event.target.value, 10)
                        onChangeAmrapReps(Number.isNaN(parsed) ? 0 : parsed)
                      }}
                    />
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Sumar repetición AMRAP"
                      onClick={() => onChangeAmrapReps(amrapReps + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
