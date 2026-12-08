import {
  calculatePlateLoadout,
  recalibrateProfileFromCycle,
} from '../domain/rules'
import type {
  EquipmentInventory,
  PlatePair,
  RecalibrationResult,
} from '../domain/types'

export interface PlateLoadoutSummary {
  text: string
  isExact: boolean
  belowBarWeight: boolean
  achievedWeightKg: number
  deltaKg: number
}

function normalizeWeight(weightKg: number): number {
  const normalized = Number(weightKg.toFixed(4))
  return Object.is(normalized, -0) ? 0 : normalized
}

function formatKgNumber(value: number): string {
  const normalized = Number(value.toFixed(2))
  return String(Object.is(normalized, -0) ? 0 : normalized)
}

function formatSignedDelta(deltaKg: number): string {
  const absFormatted = formatKgNumber(Math.abs(deltaKg))
  if (deltaKg > 0) {
    return `+${absFormatted}`
  }
  if (deltaKg < 0) {
    return `-${absFormatted}`
  }
  return '0'
}

function sortPlatePairsDesc(platePairs: readonly PlatePair[]): PlatePair[] {
  return platePairs
    .map((item) => ({
      weightKg: normalizeWeight(item.weightKg),
      pairs: Math.max(0, Math.floor(item.pairs)),
    }))
    .sort((a, b) => b.weightKg - a.weightKg)
}

export function formatPlateLoadoutSummary(
  targetWeightKg: number,
  inventory: Pick<EquipmentInventory, 'barWeightKg' | 'platePairs'>,
): PlateLoadoutSummary {
  const loadout = calculatePlateLoadout(targetWeightKg, inventory)

  if (loadout.belowBarWeight) {
    return {
      text: `Menor a barra (${formatKgNumber(loadout.barWeightKg)} kg)`,
      isExact: loadout.isExact,
      belowBarWeight: true,
      achievedWeightKg: loadout.achievedWeightKg,
      deltaKg: loadout.deltaKg,
    }
  }

  if (loadout.perSidePlates.length === 0 && loadout.isExact) {
    return {
      text: `Barra sola (${formatKgNumber(loadout.barWeightKg)} kg)`,
      isExact: true,
      belowBarWeight: false,
      achievedWeightKg: loadout.achievedWeightKg,
      deltaKg: loadout.deltaKg,
    }
  }

  const platesText = loadout.perSidePlates
    .map((plate) => `${plate.pairs}×${formatKgNumber(plate.weightKg)}`)
    .join(' + ')

  if (loadout.isExact) {
    return {
      text: `Por lado: ${platesText} kg`,
      isExact: true,
      belowBarWeight: false,
      achievedWeightKg: loadout.achievedWeightKg,
      deltaKg: loadout.deltaKg,
    }
  }

  const approxPrefix = `≈ ${formatKgNumber(loadout.achievedWeightKg)} kg (${formatSignedDelta(loadout.deltaKg)})`
  const detail =
    loadout.perSidePlates.length > 0
      ? `Por lado: ${platesText} kg`
      : 'Sin discos'

  return {
    text: `${approxPrefix} · ${detail}`,
    isExact: false,
    belowBarWeight: false,
    achievedWeightKg: loadout.achievedWeightKg,
    deltaKg: loadout.deltaKg,
  }
}

export function updatePlatePairCount(
  platePairs: PlatePair[],
  weightKg: number,
  nextPairs: number,
): PlatePair[] {
  const targetWeight = normalizeWeight(weightKg)
  const clampedPairs = Number.isFinite(nextPairs)
    ? Math.max(0, Math.floor(nextPairs))
    : 0

  const updated = platePairs.map((item) =>
    Math.abs(normalizeWeight(item.weightKg) - targetWeight) < 1e-4
      ? { weightKg: normalizeWeight(item.weightKg), pairs: clampedPairs }
      : { weightKg: normalizeWeight(item.weightKg), pairs: item.pairs },
  )

  return sortPlatePairsDesc(updated)
}

export function addOrMergePlatePair(
  platePairs: PlatePair[],
  weightKg: number,
  pairs = 1,
): PlatePair[] {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return sortPlatePairsDesc(platePairs)
  }

  const safePairs = Number.isFinite(pairs) ? Math.floor(pairs) : 0
  if (safePairs <= 0) {
    return sortPlatePairsDesc(platePairs)
  }

  const normalizedWeight = normalizeWeight(weightKg)
  let merged = false

  const nextList = platePairs.map((item) => {
    const itemWeight = normalizeWeight(item.weightKg)
    if (Math.abs(itemWeight - normalizedWeight) < 1e-4) {
      merged = true
      return {
        weightKg: itemWeight,
        pairs: Math.max(0, Math.floor(item.pairs)) + safePairs,
      }
    }
    return {
      weightKg: itemWeight,
      pairs: Math.max(0, Math.floor(item.pairs)),
    }
  })

  if (!merged) {
    nextList.push({ weightKg: normalizedWeight, pairs: safePairs })
  }

  return sortPlatePairsDesc(nextList)
}

export function removePlatePair(
  platePairs: PlatePair[],
  weightKg: number,
): PlatePair[] {
  const targetWeight = normalizeWeight(weightKg)
  const filtered = platePairs.filter(
    (item) => Math.abs(normalizeWeight(item.weightKg) - targetWeight) >= 1e-4,
  )
  return sortPlatePairsDesc(filtered)
}

export function buildRecalibrationPreview(
  weightKg: number,
  reps: number,
  tmRatio: number,
  incrementKg: number,
): RecalibrationResult {
  return recalibrateProfileFromCycle(weightKg, reps, {
    tmRatio,
    incrementKg,
  })
}
