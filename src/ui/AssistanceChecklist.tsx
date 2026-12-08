import type { AssistanceExerciseLog } from '../domain/types'

export interface AssistanceChecklistProps {
  exercises: AssistanceExerciseLog[]
  onToggleSet: (exerciseId: string, setNumber: number) => void
  onChangeSetValue: (
    exerciseId: string,
    setNumber: number,
    value: number,
  ) => void
}

export function AssistanceChecklist({
  exercises,
  onToggleSet,
  onChangeSetValue,
}: AssistanceChecklistProps) {
  if (exercises.length === 0) {
    return null
  }

  return (
    <section className="panel" aria-label="Asistencia">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Asistencia</h2>
          <p className="panel-subtitle">
            Toca cada serie para marcarla o ajusta reps / segundos.
          </p>
        </div>
      </div>

      <div className="assistance-list">
        {exercises.map((exercise) => {
          const unit = exercise.mode === 'isometric' ? 'seg' : 'reps'
          const doneCount = exercise.sets.filter((s) => s.completed).length

          return (
            <div
              key={exercise.id}
              className={`assistance-card ${exercise.isOptional ? 'is-optional' : ''}`}
            >
              <div className="assistance-header">
                <div>
                  <h3 className="assistance-name">{exercise.name}</h3>
                  <div className="tag-row">
                    <span className="tag">
                      {exercise.targetSets}×{exercise.targetRepsOrSec} {unit}
                    </span>
                    {exercise.targetWeightKg ? (
                      <span className="tag">{exercise.targetWeightKg} kg</span>
                    ) : null}
                    {exercise.isBodyweight ? (
                      <span className="tag tag-bw">Peso corporal</span>
                    ) : null}
                    {exercise.mode === 'isometric' ? (
                      <span className="tag tag-iso">Isométrico</span>
                    ) : null}
                    {exercise.isOptional ? (
                      <span className="tag tag-opt">Opcional</span>
                    ) : null}
                  </div>
                </div>
                <span className="progress-pill">
                  {doneCount}/{exercise.sets.length}
                </span>
              </div>

              {exercise.notes ? (
                <p className="assistance-notes">{exercise.notes}</p>
              ) : null}

              <div className="assistance-sets">
                {exercise.sets.map((setLog) => {
                  const currentVal =
                    exercise.mode === 'isometric'
                      ? (setLog.durationSec ?? 0)
                      : (setLog.reps ?? 0)

                  return (
                    <div
                      key={`${exercise.id}-s${setLog.setNumber}`}
                      className={`assist-set-chip ${setLog.completed ? 'is-completed' : ''}`}
                    >
                      <button
                        type="button"
                        className="assist-toggle-btn"
                        aria-label={`Marcar ${exercise.name} serie ${setLog.setNumber}`}
                        aria-pressed={setLog.completed}
                        onClick={() =>
                          onToggleSet(exercise.id, setLog.setNumber)
                        }
                      >
                        <span aria-hidden="true">
                          {setLog.completed ? '✓' : `S${setLog.setNumber}`}
                        </span>
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={999}
                        className="assist-input"
                        aria-label={`${exercise.name} serie ${setLog.setNumber} (${unit})`}
                        value={currentVal}
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10)
                          onChangeSetValue(
                            exercise.id,
                            setLog.setNumber,
                            Number.isNaN(parsed) ? 0 : parsed,
                          )
                        }}
                      />
                      <span className="assist-unit">{unit}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
