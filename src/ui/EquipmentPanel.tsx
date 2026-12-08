import { useState } from 'react'
import {
  LIFT_NAMES,
  type EquipmentInventory,
  type LiftName,
  type LiftProfile,
  type PlatePair,
} from '../domain/types'
import {
  addOrMergePlatePair,
  buildRecalibrationPreview,
  removePlatePair,
  updatePlatePairCount,
} from './equipment-view'

export interface EquipmentPanelProps {
  equipment: EquipmentInventory
  profiles: LiftProfile[]
  activeLift: LiftName
  onSaveEquipment: (next: EquipmentInventory) => Promise<void>
  onApplyRecalibration: (
    lift: LiftName,
    nextRmKg: number,
    nextTmKg: number,
  ) => Promise<void>
}

type AccessoryKey =
  | 'hasDumbbells'
  | 'hasBands'
  | 'hasBench'
  | 'hasRack'
  | 'hasPullupBar'

const ACCESSORY_OPTIONS: ReadonlyArray<{ key: AccessoryKey; label: string }> = [
  { key: 'hasDumbbells', label: 'Mancuernas' },
  { key: 'hasBands', label: 'Bandas elásticas' },
  { key: 'hasBench', label: 'Banco' },
  { key: 'hasRack', label: 'Rack' },
  { key: 'hasPullupBar', label: 'Barra de dominadas' },
]

const TM_RATIOS: ReadonlyArray<{ value: 0.85 | 0.9; label: string }> = [
  { value: 0.85, label: '85% TM' },
  { value: 0.9, label: '90% TM' },
]

function sortPairs(platePairs: readonly PlatePair[]): PlatePair[] {
  return [...platePairs]
    .map((item) => ({ weightKg: item.weightKg, pairs: item.pairs }))
    .sort((a, b) => b.weightKg - a.weightKg)
}

function formatDeltaKg(delta: number): string {
  const rounded = Number(delta.toFixed(2))
  if (Math.abs(rounded) < 1e-4) {
    return 'Sin cambios'
  }
  return rounded > 0 ? `+${rounded} kg` : `${rounded} kg`
}

export function EquipmentPanel({
  equipment,
  profiles,
  activeLift,
  onSaveEquipment,
  onApplyRecalibration,
}: EquipmentPanelProps) {
  const [syncedEquipment, setSyncedEquipment] = useState(equipment)
  const [barWeightInput, setBarWeightInput] = useState(
    String(equipment.barWeightKg),
  )
  const [platePairs, setPlatePairs] = useState<PlatePair[]>(() =>
    sortPairs(equipment.platePairs),
  )
  const [accessories, setAccessories] = useState<Record<AccessoryKey, boolean>>(
    () => ({
      hasDumbbells: equipment.hasDumbbells,
      hasBands: equipment.hasBands,
      hasBench: equipment.hasBench,
      hasRack: equipment.hasRack,
      hasPullupBar: equipment.hasPullupBar,
    }),
  )
  const [newPlateWeightInput, setNewPlateWeightInput] = useState('')
  const [newPlatePairsInput, setNewPlatePairsInput] = useState('1')
  const [equipmentSaving, setEquipmentSaving] = useState(false)
  const [equipmentFeedback, setEquipmentFeedback] = useState<string | null>(
    null,
  )
  const [equipmentError, setEquipmentError] = useState<string | null>(null)

  const [syncedActiveLift, setSyncedActiveLift] = useState<LiftName>(activeLift)
  const [selectedLift, setSelectedLift] = useState<LiftName>(activeLift)
  const initialSelectedProfile = profiles.find((p) => p.lift === activeLift)
  const [recalWeightInput, setRecalWeightInput] = useState(() =>
    initialSelectedProfile ? String(initialSelectedProfile.tm_kg) : '',
  )
  const [recalRepsInput, setRecalRepsInput] = useState('5')
  const [tmRatio, setTmRatio] = useState<0.85 | 0.9>(0.9)
  const [recalSaving, setRecalSaving] = useState(false)
  const [recalFeedback, setRecalFeedback] = useState<string | null>(null)
  const [recalError, setRecalError] = useState<string | null>(null)

  if (syncedEquipment !== equipment) {
    setSyncedEquipment(equipment)
    setBarWeightInput(String(equipment.barWeightKg))
    setPlatePairs(sortPairs(equipment.platePairs))
    setAccessories({
      hasDumbbells: equipment.hasDumbbells,
      hasBands: equipment.hasBands,
      hasBench: equipment.hasBench,
      hasRack: equipment.hasRack,
      hasPullupBar: equipment.hasPullupBar,
    })
  }

  if (syncedActiveLift !== activeLift) {
    setSyncedActiveLift(activeLift)
    setSelectedLift(activeLift)
    const profile = profiles.find((p) => p.lift === activeLift)
    if (profile) {
      setRecalWeightInput(String(profile.tm_kg))
    }
    setRecalFeedback(null)
    setRecalError(null)
  }

  const selectedProfile = profiles.find((p) => p.lift === selectedLift)
  const parsedRecalWeight = Number.parseFloat(recalWeightInput)
  const parsedRecalReps = Number.parseInt(recalRepsInput, 10)
  const preview = buildRecalibrationPreview(
    Number.isFinite(parsedRecalWeight) ? parsedRecalWeight : 0,
    Number.isFinite(parsedRecalReps) ? parsedRecalReps : 0,
    tmRatio,
    selectedProfile?.incrementKg ?? 2.5,
  )

  function handleSelectRecalLift(lift: LiftName) {
    setSelectedLift(lift)
    const profile = profiles.find((p) => p.lift === lift)
    if (profile) {
      setRecalWeightInput(String(profile.tm_kg))
    }
    setRecalFeedback(null)
    setRecalError(null)
  }

  function handleStepPlate(weightKg: number, nextPairs: number) {
    setPlatePairs((prev) => updatePlatePairCount(prev, weightKg, nextPairs))
    setEquipmentFeedback(null)
    setEquipmentError(null)
  }

  function handleRemovePlate(weightKg: number) {
    setPlatePairs((prev) => removePlatePair(prev, weightKg))
    setEquipmentFeedback(null)
    setEquipmentError(null)
  }

  function handleAddCustomPlate() {
    const parsedWeight = Number.parseFloat(newPlateWeightInput)
    const parsedPairs = Number.parseInt(newPlatePairsInput, 10)
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      setEquipmentError('Ingresa un peso de disco mayor a 0 kg.')
      return
    }
    const safePairs =
      Number.isFinite(parsedPairs) && parsedPairs > 0 ? parsedPairs : 1
    setPlatePairs((prev) => addOrMergePlatePair(prev, parsedWeight, safePairs))
    setNewPlateWeightInput('')
    setNewPlatePairsInput('1')
    setEquipmentError(null)
    setEquipmentFeedback(null)
  }

  function handleToggleAccessory(key: AccessoryKey) {
    setAccessories((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
    setEquipmentFeedback(null)
  }

  async function handleSaveEquipment() {
    const parsedBar = Number.parseFloat(barWeightInput)
    if (!Number.isFinite(parsedBar) || parsedBar < 0) {
      setEquipmentError('Ingresa un peso de barra válido (0 o mayor).')
      return
    }

    setEquipmentSaving(true)
    setEquipmentError(null)
    setEquipmentFeedback(null)
    try {
      await onSaveEquipment({
        ...equipment,
        barWeightKg: parsedBar,
        platePairs,
        hasDumbbells: accessories.hasDumbbells,
        hasBands: accessories.hasBands,
        hasBench: accessories.hasBench,
        hasRack: accessories.hasRack,
        hasPullupBar: accessories.hasPullupBar,
        updatedAt: new Date().toISOString(),
      })
      setEquipmentFeedback('Equipo guardado en tu dispositivo.')
    } catch (error) {
      setEquipmentError(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar la configuración de equipo.',
      )
    } finally {
      setEquipmentSaving(false)
    }
  }

  async function handleApplyRecalibration() {
    if (preview.estimated1RmKg <= 0 || preview.suggestedTmKg <= 0) {
      setRecalError('Ingresa un peso y repeticiones válidos para recalibrar.')
      return
    }

    setRecalSaving(true)
    setRecalError(null)
    setRecalFeedback(null)
    try {
      await onApplyRecalibration(
        selectedLift,
        preview.estimated1RmKg,
        preview.suggestedTmKg,
      )
      setRecalFeedback(
        `${selectedLift} actualizado: RM ${preview.estimated1RmKg} kg · TM ${preview.suggestedTmKg} kg.`,
      )
    } catch (error) {
      setRecalError(
        error instanceof Error
          ? error.message
          : 'No se pudo aplicar la recalibración.',
      )
    } finally {
      setRecalSaving(false)
    }
  }

  const canApplyRecalibration =
    preview.estimated1RmKg > 0 && preview.suggestedTmKg > 0 && !recalSaving

  const tmDelta =
    selectedProfile && preview.suggestedTmKg > 0
      ? preview.suggestedTmKg - selectedProfile.tm_kg
      : null

  return (
    <div className="equipment-stack">
      <section className="panel" aria-label="Mi Equipo">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Mi Equipo</h2>
            <p className="panel-subtitle">
              Configura tu barra, discos por par y accesorios para calcular
              cargas automáticamente.
            </p>
          </div>
        </div>

        <div className="equipment-bar-field">
          <label className="inline-field" htmlFor="equipment-bar-weight">
            <span className="field-label">Peso de barra (kg)</span>
            <input
              id="equipment-bar-weight"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.5}
              value={barWeightInput}
              onChange={(event) => {
                setBarWeightInput(event.target.value)
                setEquipmentFeedback(null)
                setEquipmentError(null)
              }}
            />
          </label>
        </div>

        <div className="equipment-plates-section">
          <span className="field-label">Pares de discos disponibles</span>
          {platePairs.length === 0 ? (
            <p className="panel-subtitle">
              Aún no tienes discos cargados. Añade un peso abajo.
            </p>
          ) : (
            <div className="equipment-plate-list">
              {platePairs.map((plate) => (
                <div key={plate.weightKg} className="equipment-plate-row">
                  <div className="equipment-plate-info">
                    <strong className="equipment-plate-weight">
                      {plate.weightKg} kg
                    </strong>
                    <span className="equipment-plate-sub">
                      {plate.pairs === 1 ? '1 par' : `${plate.pairs} pares`}
                    </span>
                  </div>

                  <div className="equipment-plate-actions">
                    <div className="stepper">
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`Restar par de ${plate.weightKg} kg`}
                        onClick={() =>
                          handleStepPlate(plate.weightKg, plate.pairs - 1)
                        }
                      >
                        −
                      </button>
                      <span
                        className="equipment-plate-count"
                        aria-live="polite"
                      >
                        {plate.pairs}
                      </span>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`Sumar par de ${plate.weightKg} kg`}
                        onClick={() =>
                          handleStepPlate(plate.weightKg, plate.pairs + 1)
                        }
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      className="secondary-btn equipment-remove-btn"
                      aria-label={`Eliminar disco de ${plate.weightKg} kg`}
                      onClick={() => handleRemovePlate(plate.weightKg)}
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="equipment-add-row">
            <label className="inline-field" htmlFor="equipment-new-weight">
              <span>Disco (kg)</span>
              <input
                id="equipment-new-weight"
                type="number"
                inputMode="decimal"
                min={0.25}
                step={0.25}
                placeholder="Ej. 1.25"
                value={newPlateWeightInput}
                onChange={(event) => {
                  setNewPlateWeightInput(event.target.value)
                  setEquipmentError(null)
                }}
              />
            </label>

            <label className="inline-field" htmlFor="equipment-new-pairs">
              <span>Pares</span>
              <input
                id="equipment-new-pairs"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={newPlatePairsInput}
                onChange={(event) => setNewPlatePairsInput(event.target.value)}
              />
            </label>

            <button
              type="button"
              className="secondary-btn equipment-add-btn"
              onClick={handleAddCustomPlate}
            >
              Añadir disco
            </button>
          </div>
        </div>

        <div className="equipment-accessories-section">
          <span className="field-label">Accesorios disponibles</span>
          <div className="equipment-toggles">
            {ACCESSORY_OPTIONS.map((option) => {
              const active = accessories[option.key]
              return (
                <button
                  key={option.key}
                  type="button"
                  className={`pill-btn equipment-toggle-btn ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => handleToggleAccessory(option.key)}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        {equipmentError ? (
          <p className="equipment-error" role="alert">
            {equipmentError}
          </p>
        ) : null}
        {equipmentFeedback ? (
          <p className="equipment-feedback" role="status">
            {equipmentFeedback}
          </p>
        ) : null}

        <button
          type="button"
          className="primary-save-btn"
          disabled={equipmentSaving}
          onClick={() => void handleSaveEquipment()}
        >
          {equipmentSaving ? 'Guardando equipo...' : 'Guardar equipo'}
        </button>
      </section>

      <section className="panel" aria-label="Recalibrar desde ciclo previo">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Recalibrar desde ciclo previo</h2>
            <p className="panel-subtitle">
              Calcula tu 1RM estimado (Epley) y Training Max sugerido a partir
              de una serie real.
            </p>
          </div>
        </div>

        <div className="recal-lift-selector">
          <span className="field-label">Levantamiento</span>
          <div className="lift-grid">
            {LIFT_NAMES.map((lift) => {
              const active = selectedLift === lift
              return (
                <button
                  key={lift}
                  type="button"
                  className={`pill-btn ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => handleSelectRecalLift(lift)}
                >
                  {lift}
                </button>
              )
            })}
          </div>
        </div>

        <div className="recal-inputs">
          <label className="inline-field" htmlFor="recal-weight-kg">
            <span>Peso usado (kg)</span>
            <input
              id="recal-weight-kg"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.5}
              value={recalWeightInput}
              onChange={(event) => {
                setRecalWeightInput(event.target.value)
                setRecalFeedback(null)
                setRecalError(null)
              }}
            />
          </label>

          <label className="inline-field" htmlFor="recal-reps">
            <span>Repeticiones logradas</span>
            <input
              id="recal-reps"
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              step={1}
              value={recalRepsInput}
              onChange={(event) => {
                setRecalRepsInput(event.target.value)
                setRecalFeedback(null)
                setRecalError(null)
              }}
            />
          </label>
        </div>

        <div className="recal-ratio-section">
          <span className="field-label">Porcentaje de Training Max</span>
          <div className="recal-ratio-group">
            {TM_RATIOS.map((option) => {
              const active = tmRatio === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`pill-btn ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    setTmRatio(option.value)
                    setRecalFeedback(null)
                  }}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="recal-preview" aria-live="polite">
          <div className="recal-preview-item">
            <span className="recal-preview-label">1RM estimado (Epley)</span>
            <strong className="recal-preview-value">
              {preview.estimated1RmKg > 0
                ? `${preview.estimated1RmKg} kg`
                : '—'}
            </strong>
          </div>

          <div className="recal-preview-item">
            <span className="recal-preview-label">
              TM sugerido ({Math.round(preview.tmRatio * 100)}%)
            </span>
            <strong className="recal-preview-value">
              {preview.suggestedTmKg > 0 ? `${preview.suggestedTmKg} kg` : '—'}
            </strong>
          </div>

          {selectedProfile ? (
            <div className="recal-preview-compare">
              <span>
                TM actual de {selectedLift}:{' '}
                <strong>{selectedProfile.tm_kg} kg</strong>
              </span>
              {tmDelta !== null ? (
                <span className="recal-delta">{formatDeltaKg(tmDelta)}</span>
              ) : null}
            </div>
          ) : null}
        </div>

        {recalError ? (
          <p className="recal-error" role="alert">
            {recalError}
          </p>
        ) : null}
        {recalFeedback ? (
          <p className="recal-feedback" role="status">
            {recalFeedback}
          </p>
        ) : null}

        <button
          type="button"
          className="primary-save-btn"
          disabled={!canApplyRecalibration}
          onClick={() => void handleApplyRecalibration()}
        >
          {recalSaving ? 'Aplicando...' : 'Aplicar al levantamiento'}
        </button>
      </section>
    </div>
  )
}
