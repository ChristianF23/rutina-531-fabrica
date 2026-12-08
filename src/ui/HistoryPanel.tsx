import { useState } from 'react'
import { LIFT_NAMES, type WorkoutSession } from '../domain/types'
import {
  HISTORY_CHART_VIEWBOX,
  buildHistoryChartModel,
  filterAndSortSessions,
  formatDurationLabel,
  formatFilterSummary,
  type HistoryChartMetric,
  type HistoryLiftFilter,
} from './history-view'

export interface HistoryPanelProps {
  sessions: WorkoutSession[]
  initialLiftFilter?: HistoryLiftFilter
}

const CHART_METRICS: ReadonlyArray<{ id: HistoryChartMetric; label: string }> = [
  { id: 'estimated1Rm', label: '1RM est.' },
  { id: 'amrapReps', label: 'Reps AMRAP' },
  { id: 'durationMin', label: 'Duración' },
]

function countCompletedSets(sets: ReadonlyArray<{ completed: boolean }>): number {
  return sets.filter((set) => set.completed).length
}

export function HistoryPanel({
  sessions,
  initialLiftFilter = 'all',
}: HistoryPanelProps) {
  const [liftFilter, setLiftFilter] =
    useState<HistoryLiftFilter>(initialLiftFilter)
  const [metric, setMetric] = useState<HistoryChartMetric>('estimated1Rm')

  const sortedSessions = filterAndSortSessions(sessions, liftFilter, 'desc')
  const chart = buildHistoryChartModel(sessions, liftFilter, metric)
  const filterOptions: ReadonlyArray<{ id: HistoryLiftFilter; label: string }> = [
    { id: 'all', label: 'Todos' },
    ...LIFT_NAMES.map((lift) => ({ id: lift, label: lift })),
  ]

  const topGuideY = HISTORY_CHART_VIEWBOX.paddingY
  const midGuideY = HISTORY_CHART_VIEWBOX.height / 2
  const bottomGuideY =
    HISTORY_CHART_VIEWBOX.height - HISTORY_CHART_VIEWBOX.paddingY

  return (
    <div className="history-stack">
      <section className="panel" aria-label="Tendencia e historial de sesiones">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Historial y progreso</h2>
            <p className="panel-subtitle">
              {formatFilterSummary(liftFilter, sortedSessions.length)}
            </p>
          </div>
          <span className="progress-pill">
            {sortedSessions.length}{' '}
            {sortedSessions.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        <div
          className="history-filter-bar"
          role="group"
          aria-label="Filtrar historial por levantamiento"
        >
          {filterOptions.map((option) => {
            const isActive = liftFilter === option.id
            return (
              <button
                key={option.id}
                type="button"
                className={`pill-btn history-filter-btn ${isActive ? 'is-active' : ''}`}
                aria-pressed={isActive}
                onClick={() => setLiftFilter(option.id)}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        <div className="chart-section">
          <div
            className="chart-metric-tabs"
            role="group"
            aria-label="Seleccionar métrica del gráfico"
          >
            {CHART_METRICS.map((item) => {
              const isActive = metric === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`pill-btn chart-metric-btn ${isActive ? 'is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => setMetric(item.id)}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {chart.points.length >= 2 ? (
            <div className="chart-card">
              <div className="chart-legend">
                <span className="chart-legend-item">
                  Mín:{' '}
                  <strong>
                    {chart.minValue} {chart.unit}
                  </strong>
                </span>
                <span className="chart-legend-item">
                  Máx:{' '}
                  <strong>
                    {chart.maxValue} {chart.unit}
                  </strong>
                </span>
                <span className="chart-legend-item">
                  Último:{' '}
                  <strong>
                    {chart.latestValue} {chart.unit}
                  </strong>
                </span>
              </div>

              <svg
                className="chart-svg"
                viewBox={`0 0 ${chart.width} ${chart.height}`}
                role="img"
                aria-label={`Gráfico de ${chart.title} (${chart.points.length} sesiones, mínimo ${chart.minValue} ${chart.unit}, máximo ${chart.maxValue} ${chart.unit})`}
              >
                <line
                  className="chart-grid-line"
                  x1={HISTORY_CHART_VIEWBOX.paddingX}
                  y1={topGuideY}
                  x2={chart.width - HISTORY_CHART_VIEWBOX.paddingX}
                  y2={topGuideY}
                />
                <line
                  className="chart-grid-line"
                  x1={HISTORY_CHART_VIEWBOX.paddingX}
                  y1={midGuideY}
                  x2={chart.width - HISTORY_CHART_VIEWBOX.paddingX}
                  y2={midGuideY}
                />
                <line
                  className="chart-grid-line"
                  x1={HISTORY_CHART_VIEWBOX.paddingX}
                  y1={bottomGuideY}
                  x2={chart.width - HISTORY_CHART_VIEWBOX.paddingX}
                  y2={bottomGuideY}
                />

                <polyline
                  className="chart-polyline"
                  fill="none"
                  points={chart.polylinePoints}
                />

                {chart.points.map((point) => (
                  <circle
                    key={point.sessionId}
                    className="chart-point"
                    cx={point.x}
                    cy={point.y}
                    r={4}
                  >
                    <title>{point.label}</title>
                  </circle>
                ))}
              </svg>

              <div className="chart-axis-dates">
                <span>{chart.points[0].date}</span>
                <span>{chart.points[chart.points.length - 1].date}</span>
              </div>
            </div>
          ) : chart.points.length === 1 ? (
            <div className="chart-empty" role="status">
              <strong className="chart-single-value">
                {chart.points[0].value} {chart.unit}
              </strong>
              <p className="chart-empty-text">
                Dato único ({chart.points[0].date} · {chart.points[0].lift}).
                Guarda al menos 2 sesiones con {chart.title.toLowerCase()} para
                trazar la tendencia.
              </p>
            </div>
          ) : (
            <div className="chart-empty" role="status">
              <p className="chart-empty-text">
                Aún no hay datos de {chart.title.toLowerCase()} para este filtro.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="panel" aria-label="Listado cronológico de sesiones">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Sesiones guardadas</h2>
            <p className="panel-subtitle">
              Toca una tarjeta para ver series, asistencia y notas.
            </p>
          </div>
        </div>

        {sortedSessions.length === 0 ? (
          <div className="history-empty">
            <p>No hay sesiones guardadas para este filtro todavía.</p>
          </div>
        ) : (
          <div className="history-list">
            {sortedSessions.map((session) => {
              const mainDone = countCompletedSets(session.mainSets)
              const fslDone = countCompletedSets(session.fslSets)
              const hasDuration =
                typeof session.durationSec === 'number' &&
                Number.isFinite(session.durationSec) &&
                session.durationSec > 0

              return (
                <details key={session.id} className="history-card">
                  <summary className="history-card-summary">
                    <div className="history-card-top">
                      <div className="history-card-heading">
                        <strong className="history-card-lift">
                          {session.lift}
                        </strong>
                        <span className="history-card-cycle">
                          C{session.cycle} · S{session.week}
                        </span>
                      </div>
                      <span className="history-card-date">{session.date}</span>
                    </div>

                    <div className="history-card-metrics">
                      {session.estimated1RmKg > 0 ? (
                        <span className="history-metric-chip">
                          1RM est. <strong>{session.estimated1RmKg} kg</strong>
                        </span>
                      ) : null}
                      {session.week <= 3 && session.topSetReps > 0 ? (
                        <span className="history-metric-chip">
                          AMRAP <strong>{session.topSetReps} reps</strong>
                        </span>
                      ) : null}
                      <span className="history-metric-chip history-metric-xp">
                        +{session.xpEarned} XP
                      </span>
                      {hasDuration ? (
                        <span className="history-metric-chip">
                          {formatDurationLabel(session.durationSec)}
                        </span>
                      ) : null}
                    </div>
                  </summary>

                  <div className="history-card-body">
                    <div className="history-detail-grid">
                      <div className="history-detail-item">
                        <span className="history-detail-label">TM / RM</span>
                        <strong className="history-detail-value">
                          {session.tm_kg} / {session.rm_kg} kg
                        </strong>
                      </div>
                      <div className="history-detail-item">
                        <span className="history-detail-label">
                          Series principales
                        </span>
                        <strong className="history-detail-value">
                          {mainDone}/{session.mainSets.length}
                        </strong>
                      </div>
                      <div className="history-detail-item">
                        <span className="history-detail-label">FSL</span>
                        <strong className="history-detail-value">
                          {fslDone}/{session.fslSets.length}
                        </strong>
                      </div>
                      <div className="history-detail-item">
                        <span className="history-detail-label">Duración</span>
                        <strong className="history-detail-value">
                          {formatDurationLabel(session.durationSec)}
                        </strong>
                      </div>
                    </div>

                    {session.assistance.length > 0 ? (
                      <div className="history-assistance">
                        <span className="history-detail-label">Asistencia</span>
                        <ul className="history-assistance-list">
                          {session.assistance.map((exercise) => {
                            const doneSets = countCompletedSets(exercise.sets)
                            return (
                              <li
                                key={exercise.id}
                                className="history-assistance-item"
                              >
                                <span>{exercise.name}</span>
                                <strong>
                                  {doneSets}/{exercise.sets.length}
                                </strong>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    ) : null}

                    {session.notes || session.cooldownNotes ? (
                      <div className="history-notes">
                        {session.notes ? (
                          <p className="history-note-line">
                            <strong>Notas:</strong> {session.notes}
                          </p>
                        ) : null}
                        {session.cooldownNotes ? (
                          <p className="history-note-line">
                            <strong>Vuelta a la calma:</strong>{' '}
                            {session.cooldownNotes}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
