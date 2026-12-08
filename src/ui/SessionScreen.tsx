import { useEffect, useState, type ChangeEvent } from 'react'
import {
  LIFT_NAMES,
  type AppPreferences,
  type AppTheme,
  type CycleGoal,
  type EquipmentInventory,
  type GamificationProfile,
  type LiftName,
  type LiftProfile,
  type SessionBlockKey,
  type WeekNumber,
  type WorkoutSession,
} from '../domain/types'
import {
  ensureSeedData,
  exportBackupJson,
  getCycleGoals,
  getEquipment,
  getGamificationProfile,
  getPreferences,
  getProfiles,
  getSessions,
  importBackupJson,
  saveCycleGoal,
  saveEquipment,
  savePreferences,
  saveProfile,
  saveWorkoutSession,
} from '../storage/db'
import { AssistanceChecklist } from './AssistanceChecklist'
import { CoachPanel } from './CoachPanel'
import { EquipmentPanel } from './EquipmentPanel'
import { GamificationPanel } from './GamificationPanel'
import { HistoryPanel } from './HistoryPanel'
import { SessionTimerBar } from './SessionTimerBar'
import { SetChecklist } from './SetChecklist'
import {
  activateTimerBlock,
  cancelRestCountdown,
  createInitialTimerState,
  extractPersistedTiming,
  pauseTimer,
  resetTimer,
  startOrResumeTimer,
  startRestCountdown,
  type SessionTimerState,
} from './session-timer'
import {
  buildXpLevelProgress,
  getTmRecalibrationAlert,
} from './gamification-view'
import {
  buildDraftPreview,
  buildWorkoutSessionFromDraft,
  createSessionDraft,
  toggleAssistanceSet,
  toggleDraftSet,
  updateAssistanceSetValue,
  updateDraftAmrapReps,
  type SessionDraft,
} from './session-draft'

const WEEKS: readonly WeekNumber[] = [1, 2, 3, 4]

type ActiveTab = 'session' | 'progress' | 'equipment'

interface SaveFeedback {
  lift: LiftName
  xpEarned: number
  estimated1RmKg: number
}

export function SessionScreen() {
  const [profiles, setProfiles] = useState<LiftProfile[]>([])
  const [gamification, setGamification] = useState<GamificationProfile | null>(
    null,
  )
  const [equipment, setEquipment] = useState<EquipmentInventory | null>(null)
  const [preferences, setPreferences] = useState<AppPreferences | null>(null)
  const [cycleGoal, setCycleGoal] = useState<CycleGoal | null>(null)
  const [sessions, setSessions] = useState<WorkoutSession[]>([])
  const [timerState, setTimerState] = useState<SessionTimerState>(() =>
    createInitialTimerState(90),
  )
  const [activeTab, setActiveTab] = useState<ActiveTab>('session')
  const [draft, setDraft] = useState<SessionDraft | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [saveFeedback, setSaveFeedback] = useState<SaveFeedback | null>(null)
  const [backupMessage, setBackupMessage] = useState<string | null>(null)

  const [editingWeights, setEditingWeights] = useState(false)
  const [rmInput, setRmInput] = useState('')
  const [tmInput, setTmInput] = useState('')
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  )

  const activeTheme: AppTheme = preferences?.theme ?? 'vader'

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        activeTheme === 'vader' ? '#08090c' : '#0b1020',
      )
    }
  }, [activeTheme])

  useEffect(() => {
    function handleOnline() {
      setIsOffline(false)
    }
    function handleOffline() {
      setIsOffline(true)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    let active = true

    async function bootstrap() {
      try {
        const seeded = await ensureSeedData()
        const loadedSessions = await getSessions()
        if (!active) return
        setProfiles(seeded.profiles)
        setGamification(seeded.gamification)
        setEquipment(seeded.equipment)
        setPreferences(seeded.preferences)
        setCycleGoal(seeded.cycleGoals[0] ?? null)
        setTimerState(
          createInitialTimerState(seeded.preferences.defaultRestSec),
        )
        setSessions(loadedSessions)
        const initialProfile =
          seeded.profiles.find((p) => p.lift === 'Deadlift') ??
          seeded.profiles[0]
        if (initialProfile) {
          setDraft(createSessionDraft(initialProfile))
          setRmInput(String(initialProfile.rm_kg))
          setTmInput(String(initialProfile.tm_kg))
        }
      } catch (error) {
        if (!active) return
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'No se pudo inicializar la base local.',
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void bootstrap()
    return () => {
      active = false
    }
  }, [])

  const activeProfile = draft
    ? profiles.find((profile) => profile.lift === draft.lift)
    : undefined

  function selectLift(lift: LiftName) {
    const profile = profiles.find((p) => p.lift === lift)
    if (!profile) return
    setDraft(createSessionDraft(profile))
    setRmInput(String(profile.rm_kg))
    setTmInput(String(profile.tm_kg))
    setEditingWeights(false)
    setSaveFeedback(null)
    setErrorMessage(null)
    setTimerState(resetTimer(preferences?.defaultRestSec ?? 90))
  }

  function touchTimerBlock(block: SessionBlockKey) {
    setTimerState((prev) => activateTimerBlock(prev, block, Date.now()))
  }

  function changeWeek(week: WeekNumber) {
    if (!activeProfile || !draft) return
    setDraft(
      createSessionDraft(activeProfile, {
        cycle: draft.cycle,
        week,
        date: draft.date,
      }),
    )
    setSaveFeedback(null)
  }

  function changeCycle(nextCycle: number) {
    if (!activeProfile || !draft) return
    const safeCycle = Math.max(1, nextCycle)
    setDraft(
      createSessionDraft(activeProfile, {
        cycle: safeCycle,
        week: draft.week,
        date: draft.date,
      }),
    )
    setSaveFeedback(null)
  }

  async function handleSaveWeights() {
    if (!activeProfile || !draft) return
    const nextRm = Number.parseFloat(rmInput)
    const nextTm = Number.parseFloat(tmInput)

    if (
      !Number.isFinite(nextRm) ||
      nextRm <= 0 ||
      !Number.isFinite(nextTm) ||
      nextTm <= 0
    ) {
      setErrorMessage('Ingresa valores válidos mayores a 0 para RM y TM.')
      return
    }

    const updatedProfile: LiftProfile = {
      ...activeProfile,
      rm_kg: nextRm,
      tm_kg: nextTm,
      currentCycle: draft.cycle,
      currentWeek: draft.week,
      updatedAt: new Date().toISOString(),
    }

    try {
      await saveProfile(updatedProfile)
      setProfiles((prev) =>
        prev.map((item) =>
          item.lift === updatedProfile.lift ? updatedProfile : item,
        ),
      )
      setDraft(
        createSessionDraft(updatedProfile, {
          cycle: draft.cycle,
          week: draft.week,
          date: draft.date,
        }),
      )
      setEditingWeights(false)
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo actualizar el perfil del levantamiento.',
      )
    }
  }

  async function handleSaveSession() {
    if (!draft || !activeProfile) return
    setSaving(true)
    setErrorMessage(null)
    setSaveFeedback(null)

    try {
      const timing = extractPersistedTiming(timerState, Date.now())
      const sessionPayload = buildWorkoutSessionFromDraft(draft, timing)
      const result = await saveWorkoutSession(sessionPayload)
      setGamification(result.gamification)
      setSessions(await getSessions())
      setTimerState(resetTimer(preferences?.defaultRestSec ?? 90))

      const updatedProfile: LiftProfile = {
        ...activeProfile,
        currentCycle: draft.cycle,
        currentWeek: draft.week,
        updatedAt: new Date().toISOString(),
      }
      await saveProfile(updatedProfile)
      setProfiles((prev) =>
        prev.map((item) =>
          item.lift === updatedProfile.lift ? updatedProfile : item,
        ),
      )

      setSaveFeedback({
        lift: result.session.lift,
        xpEarned: result.session.xpEarned,
        estimated1RmKg: result.session.estimated1RmKg,
      })
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Ocurrió un error al guardar la sesión.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveEquipment(next: EquipmentInventory) {
    const saved = await saveEquipment(next)
    setEquipment(saved)
  }

  async function handleSaveCycleGoal(next: CycleGoal) {
    const saved = await saveCycleGoal(next)
    setCycleGoal(saved)
  }

  async function handleToggleTheme() {
    const nextTheme: AppTheme = activeTheme === 'vader' ? 'classic' : 'vader'
    const basePrefs: AppPreferences = preferences ?? {
      id: 'default',
      theme: activeTheme,
      defaultRestSec: 90,
      soundEnabled: true,
      vibrationEnabled: true,
      updatedAt: new Date().toISOString(),
    }
    const nextPrefs: AppPreferences = {
      ...basePrefs,
      theme: nextTheme,
      updatedAt: new Date().toISOString(),
    }
    setPreferences(nextPrefs)
    try {
      const saved = await savePreferences(nextPrefs)
      setPreferences(saved)
    } catch (error) {
      setPreferences(basePrefs)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar la preferencia de tema.',
      )
    }
  }

  async function handleApplyRecalibration(
    lift: LiftName,
    nextRmKg: number,
    nextTmKg: number,
  ) {
    const targetProfile = profiles.find((item) => item.lift === lift)
    if (!targetProfile) {
      throw new Error(`No se encontró el perfil de ${lift}.`)
    }

    const updatedProfile: LiftProfile = {
      ...targetProfile,
      rm_kg: nextRmKg,
      tm_kg: nextTmKg,
      updatedAt: new Date().toISOString(),
    }

    await saveProfile(updatedProfile)
    setProfiles((prev) =>
      prev.map((item) => (item.lift === lift ? updatedProfile : item)),
    )

    if (draft && draft.lift === lift) {
      setDraft(
        createSessionDraft(updatedProfile, {
          cycle: draft.cycle,
          week: draft.week,
          date: draft.date,
        }),
      )
      setRmInput(String(updatedProfile.rm_kg))
      setTmInput(String(updatedProfile.tm_kg))
    }
  }

  async function handleExportBackup() {
    try {
      const json = await exportBackupJson()
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `rutina-531-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      setBackupMessage('Respaldo JSON exportado.')
    } catch (error) {
      setBackupMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo exportar el respaldo.',
      )
    }
  }

  async function handleImportBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const text = await file.text()
      await importBackupJson(text)
      let refreshedProfiles = await getProfiles()
      if (refreshedProfiles.length === 0) {
        const seeded = await ensureSeedData()
        refreshedProfiles = seeded.profiles
        setGamification(seeded.gamification)
        setEquipment(seeded.equipment)
        setPreferences(seeded.preferences)
        setCycleGoal(seeded.cycleGoals[0] ?? null)
      } else {
        const [
          refreshedGamification,
          refreshedEquipment,
          refreshedPreferences,
          refreshedGoals,
        ] = await Promise.all([
          getGamificationProfile(),
          getEquipment(),
          getPreferences(),
          getCycleGoals(),
        ])
        setGamification(refreshedGamification ?? null)
        if (
          refreshedEquipment &&
          refreshedPreferences &&
          refreshedGoals.length > 0
        ) {
          setEquipment(refreshedEquipment)
          setPreferences(refreshedPreferences)
          setCycleGoal(refreshedGoals[0] ?? null)
        } else {
          const seeded = await ensureSeedData()
          setEquipment(refreshedEquipment ?? seeded.equipment)
          setPreferences(refreshedPreferences ?? seeded.preferences)
          setCycleGoal(refreshedGoals[0] ?? seeded.cycleGoals[0] ?? null)
        }
      }
      setSessions(await getSessions())
      setProfiles(refreshedProfiles)
      const target =
        refreshedProfiles.find((p) => p.lift === draft?.lift) ??
        refreshedProfiles[0]
      if (target) {
        setDraft(createSessionDraft(target))
        setRmInput(String(target.rm_kg))
        setTmInput(String(target.tm_kg))
      }
      setSaveFeedback(null)
      setErrorMessage(null)
      setBackupMessage('Respaldo JSON restaurado correctamente.')
    } catch (error) {
      setBackupMessage(
        error instanceof Error
          ? error.message
          : 'Archivo de respaldo inválido.',
      )
    }
  }

  if (loading) {
    return (
      <main className="app-shell">
        <p className="loading-text">Cargando rutina 5/3/1...</p>
      </main>
    )
  }

  if (!draft) {
    return (
      <main className="app-shell">
        <p className="error-banner">
          {errorMessage ?? 'No se encontraron perfiles de levantamiento.'}
        </p>
      </main>
    )
  }

  const preview = buildDraftPreview(draft)
  const xpSummary = buildXpLevelProgress(gamification?.totalXp ?? 0)
  const tmAlert = getTmRecalibrationAlert(draft)

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div>
          <h1 className="app-title">Rutina 5/3/1</h1>
          <p className="app-subtitle">
            Nivel {xpSummary.level} · {xpSummary.rankTitle} · {xpSummary.totalXp}{' '}
            XP · Racha {gamification?.currentStreak ?? 0}
          </p>
        </div>
        <div className="top-bar-right">
          <button
            type="button"
            className="theme-toggle-btn"
            aria-label={
              activeTheme === 'vader'
                ? 'Cambiar a tema Clásico Azul'
                : 'Cambiar a tema Darth Vader'
            }
            onClick={() => void handleToggleTheme()}
          >
            <span className="theme-dot" aria-hidden="true" />
            <span>{activeTheme === 'vader' ? 'Vader' : 'Clásico'}</span>
          </button>
          <div className="quick-summary" aria-label="Resumen actual de sesión">
            <span>
              {preview.completedSetsCount}/{preview.totalSetsCount} series
            </span>
            <strong>+{preview.xpEarned} XP</strong>
          </div>
        </div>
      </header>

      <div className="tab-bar" role="tablist" aria-label="Vistas principales">
        <button
          id="tab-session"
          type="button"
          role="tab"
          aria-selected={activeTab === 'session'}
          aria-controls="panel-session"
          className={`tab-btn ${activeTab === 'session' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('session')}
        >
          Sesión
        </button>
        <button
          id="tab-progress"
          type="button"
          role="tab"
          aria-selected={activeTab === 'progress'}
          aria-controls="panel-progress"
          className={`tab-btn ${activeTab === 'progress' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('progress')}
        >
          Progreso ({gamification?.unlockedBadges.length ?? 0})
        </button>
        <button
          id="tab-equipment"
          type="button"
          role="tab"
          aria-selected={activeTab === 'equipment'}
          aria-controls="panel-equipment"
          className={`tab-btn ${activeTab === 'equipment' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('equipment')}
        >
          Equipo
        </button>
      </div>

      {isOffline ? (
        <div className="offline-banner" role="status">
          Modo sin conexión — tus sesiones se guardan localmente en este
          dispositivo.
        </div>
      ) : null}

      {errorMessage ? (
        <div className="error-banner" role="alert">
          {errorMessage}
        </div>
      ) : null}

      {saveFeedback ? (
        <div className="success-banner" role="status">
          <strong>Sesión de {saveFeedback.lift} guardada.</strong>{' '}
          <span>
            +{saveFeedback.xpEarned} XP · 1RM est.:{' '}
            {saveFeedback.estimated1RmKg > 0
              ? `${saveFeedback.estimated1RmKg} kg`
              : '—'}
          </span>
        </div>
      ) : null}

      {activeTab === 'progress' ? (
        <div
          id="panel-progress"
          role="tabpanel"
          aria-labelledby="tab-progress"
          className="progress-stack"
        >
          <GamificationPanel
            gamification={gamification}
            activeLift={draft.lift}
            liveEstimated1RmKg={preview.estimated1RmKg}
          />
          {activeProfile && equipment && cycleGoal ? (
            <CoachPanel
              activeProfile={activeProfile}
              sessions={sessions}
              equipment={equipment}
              gamification={gamification}
              cycleGoal={cycleGoal}
              onSaveCycleGoal={handleSaveCycleGoal}
            />
          ) : null}
          <HistoryPanel sessions={sessions} initialLiftFilter={draft.lift} />
        </div>
      ) : activeTab === 'equipment' ? (
        <div
          id="panel-equipment"
          role="tabpanel"
          aria-labelledby="tab-equipment"
        >
          {equipment ? (
            <EquipmentPanel
              equipment={equipment}
              profiles={profiles}
              activeLift={draft.lift}
              onSaveEquipment={handleSaveEquipment}
              onApplyRecalibration={handleApplyRecalibration}
            />
          ) : (
            <section className="panel">
              <p className="loading-text">Cargando configuración de equipo...</p>
            </section>
          )}
        </div>
      ) : (
        <div
          id="panel-session"
          role="tabpanel"
          aria-labelledby="tab-session"
          className="session-tab-panel"
        >
      <section className="panel" aria-label="Configuración de sesión">
        <div className="lift-grid" role="group" aria-label="Levantamiento">
          {LIFT_NAMES.map((lift) => (
            <button
              key={lift}
              type="button"
              className={`pill-btn ${draft.lift === lift ? 'is-active' : ''}`}
              aria-pressed={draft.lift === lift}
              onClick={() => selectLift(lift)}
            >
              {lift}
            </button>
          ))}
        </div>

        <div className="schedule-row">
          <div className="cycle-control">
            <span className="field-label">Ciclo</span>
            <div className="stepper">
              <button
                type="button"
                className="stepper-btn"
                aria-label="Reducir ciclo"
                onClick={() => changeCycle(draft.cycle - 1)}
              >
                −
              </button>
              <span className="cycle-value">{draft.cycle}</span>
              <button
                type="button"
                className="stepper-btn"
                aria-label="Aumentar ciclo"
                onClick={() => changeCycle(draft.cycle + 1)}
              >
                +
              </button>
            </div>
          </div>

          <div className="week-control">
            <span className="field-label">Semana</span>
            <div className="week-pills" role="group" aria-label="Semana">
              {WEEKS.map((week) => (
                <button
                  key={week}
                  type="button"
                  className={`week-btn ${draft.week === week ? 'is-active' : ''}`}
                  aria-pressed={draft.week === week}
                  onClick={() => changeWeek(week)}
                >
                  {week === 4 ? 'S4 Deload' : `S${week}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="profile-bar">
          <div className="profile-metrics">
            <span>
              RM: <strong>{draft.rm_kg} kg</strong>
            </span>
            <span>
              TM: <strong>{draft.tm_kg} kg</strong>
            </span>
            {preview.estimated1RmKg > 0 ? (
              <span>
                1RM est.: <strong>{preview.estimated1RmKg} kg</strong>
              </span>
            ) : null}
          </div>
          <button
            type="button"
            className="text-btn"
            aria-expanded={editingWeights}
            onClick={() => {
              if (!editingWeights && activeProfile) {
                setRmInput(String(activeProfile.rm_kg))
                setTmInput(String(activeProfile.tm_kg))
              }
              setEditingWeights((prev) => !prev)
            }}
          >
            {editingWeights ? 'Cancelar' : 'Editar RM/TM'}
          </button>
        </div>

        {editingWeights ? (
          <div className="weight-editor">
            <label className="inline-field">
              <span>RM (kg)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                min="0.5"
                value={rmInput}
                onChange={(event) => setRmInput(event.target.value)}
              />
            </label>
            <label className="inline-field">
              <span>TM (kg)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                min="0.5"
                value={tmInput}
                onChange={(event) => setTmInput(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => void handleSaveWeights()}
            >
              Aplicar
            </button>
          </div>
        ) : null}
      </section>

      <SessionTimerBar
        timerState={timerState}
        soundEnabled={preferences?.soundEnabled ?? true}
        vibrationEnabled={preferences?.vibrationEnabled ?? true}
        onToggleRun={() =>
          setTimerState((prev) =>
            prev.isRunning
              ? pauseTimer(prev, Date.now())
              : startOrResumeTimer(prev, Date.now()),
          )
        }
        onReset={() =>
          setTimerState(resetTimer(preferences?.defaultRestSec ?? 90))
        }
        onStartRest={(durationSec) =>
          setTimerState((prev) =>
            startRestCountdown(prev, durationSec, Date.now()),
          )
        }
        onCancelRest={() => setTimerState((prev) => cancelRestCountdown(prev))}
      />

      <SetChecklist
        title="Calentamiento"
        subtitle="40% · 50% · 60% del TM"
        category="warmup"
        sets={draft.warmupSets}
        equipment={equipment}
        onToggleSet={(category, setId) => {
          touchTimerBlock('warmup')
          setDraft((prev) =>
            prev ? toggleDraftSet(prev, category, setId) : prev,
          )
        }}
      />

      <SetChecklist
        title="Series principales"
        subtitle={
          draft.week === 4
            ? 'Semana de descarga (sin AMRAP)'
            : 'Última serie AMRAP (+): registra las reps reales'
        }
        category="main"
        sets={draft.mainSets}
        amrapReps={draft.topSetReps}
        equipment={equipment}
        onToggleSet={(category, setId) => {
          touchTimerBlock('main')
          setDraft((prev) =>
            prev ? toggleDraftSet(prev, category, setId) : prev,
          )
        }}
        onChangeAmrapReps={(reps) => {
          touchTimerBlock('main')
          setDraft((prev) => (prev ? updateDraftAmrapReps(prev, reps) : prev))
        }}
      />

      {tmAlert.shouldSuggest ? (
        <div className="tm-alert-banner" role="status">
          <div className="tm-alert-body">
            <strong>Sugerencia: considera subir tu TM</strong>
            <p>
              Lograste {tmAlert.achievedReps} reps en el AMRAP de semana{' '}
              {draft.week} (umbral ≥ {tmAlert.thresholdReps}). El TM actual (
              {draft.tm_kg} kg) podría estar ligero.
            </p>
          </div>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              if (activeProfile) {
                setRmInput(String(activeProfile.rm_kg))
                setTmInput(String(activeProfile.tm_kg))
              }
              setEditingWeights(true)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            Ajustar TM
          </button>
        </div>
      ) : null}

      <SetChecklist
        title="First Set Last (FSL)"
        subtitle="5×5 con el peso de la primera serie principal"
        category="fsl"
        sets={draft.fslSets}
        equipment={equipment}
        onToggleSet={(category, setId) => {
          touchTimerBlock('fsl')
          setDraft((prev) =>
            prev ? toggleDraftSet(prev, category, setId) : prev,
          )
        }}
      />

      <AssistanceChecklist
        exercises={draft.assistance}
        onToggleSet={(exerciseId, setNumber) => {
          touchTimerBlock('assistance')
          setDraft((prev) =>
            prev ? toggleAssistanceSet(prev, exerciseId, setNumber) : prev,
          )
        }}
        onChangeSetValue={(exerciseId, setNumber, value) => {
          touchTimerBlock('assistance')
          setDraft((prev) =>
            prev
              ? updateAssistanceSetValue(prev, exerciseId, setNumber, value)
              : prev,
          )
        }}
      />

      <section className="panel" aria-label="Vuelta a la calma y notas">
        <button
          type="button"
          className={`cooldown-btn ${draft.cooldownDone ? 'is-completed' : ''}`}
          aria-pressed={draft.cooldownDone}
          onClick={() => {
            touchTimerBlock('cooldown')
            setDraft((prev) =>
              prev ? { ...prev, cooldownDone: !prev.cooldownDone } : prev,
            )
          }}
        >
          <span className="check-circle" aria-hidden="true">
            {draft.cooldownDone ? '✓' : '○'}
          </span>
          <span>Vuelta a la calma completada</span>
        </button>

        <label className="textarea-field">
          <span className="field-label">Notas de vuelta a la calma</span>
          <input
            type="text"
            placeholder="Ej. Movilidad de cadera y estiramientos 5 min"
            value={draft.cooldownNotes}
            onChange={(event) =>
              setDraft((prev) =>
                prev ? { ...prev, cooldownNotes: event.target.value } : prev,
              )
            }
          />
        </label>

        <label className="textarea-field">
          <span className="field-label">Notas de la sesión</span>
          <textarea
            rows={2}
            placeholder="Ej. Peso ligero, técnica limpia, fatiga baja..."
            value={draft.notes}
            onChange={(event) =>
              setDraft((prev) =>
                prev ? { ...prev, notes: event.target.value } : prev,
              )
            }
          />
        </label>
      </section>

      <div className="sticky-save-bar">
        <button
          type="button"
          className="primary-save-btn"
          disabled={saving}
          onClick={() => void handleSaveSession()}
        >
          {saving ? 'Guardando...' : `Guardar sesión (+${preview.xpEarned} XP)`}
        </button>
      </div>
        </div>
      )}

      <details className="backup-panel">
        <summary>Respaldos locales (JSON)</summary>
        <div className="backup-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void handleExportBackup()}
          >
            Exportar JSON
          </button>
          <label className="secondary-btn file-btn">
            Importar JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={(event) => void handleImportBackup(event)}
            />
          </label>
        </div>
        {backupMessage ? <p className="backup-note">{backupMessage}</p> : null}
      </details>
    </main>
  )
}
