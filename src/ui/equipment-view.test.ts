import { describe, expect, it } from 'vitest'
import type { EquipmentInventory, PlatePair } from '../domain/types'
import {
  addOrMergePlatePair,
  buildRecalibrationPreview,
  formatPlateLoadoutSummary,
  removePlatePair,
  updatePlatePairCount,
} from './equipment-view'

const HOME_INVENTORY: Pick<EquipmentInventory, 'barWeightKg' | 'platePairs'> = {
  barWeightKg: 10,
  platePairs: [
    { weightKg: 5, pairs: 2 },
    { weightKg: 2.5, pairs: 2 },
  ],
}

describe('equipment-view helpers', () => {
  describe('formatPlateLoadoutSummary', () => {
    it('formats targets below bar weight clearly', () => {
      const summary = formatPlateLoadoutSummary(7.5, HOME_INVENTORY)
      expect(summary).toEqual({
        text: 'Menor a barra (10 kg)',
        isExact: false,
        belowBarWeight: true,
        achievedWeightKg: 10,
        deltaKg: 2.5,
      })
    })

    it('formats exact bar-only weight without plates', () => {
      const summary = formatPlateLoadoutSummary(10, HOME_INVENTORY)
      expect(summary).toEqual({
        text: 'Barra sola (10 kg)',
        isExact: true,
        belowBarWeight: false,
        achievedWeightKg: 10,
        deltaKg: 0,
      })
    })

    it('formats exact plate combination per side', () => {
      const summary = formatPlateLoadoutSummary(25, HOME_INVENTORY)
      expect(summary).toEqual({
        text: 'Por lado: 1×5 + 1×2.5 kg',
        isExact: true,
        belowBarWeight: false,
        achievedWeightKg: 25,
        deltaKg: 0,
      })
    })

    it('formats approximate loadout with plates and delta', () => {
      const summary = formatPlateLoadoutSummary(16.25, HOME_INVENTORY)
      expect(summary).toEqual({
        text: '≈ 15 kg (-1.25) · Por lado: 1×2.5 kg',
        isExact: false,
        belowBarWeight: false,
        achievedWeightKg: 15,
        deltaKg: -1.25,
      })
    })

    it('formats approximate loadout when no plates are available', () => {
      const emptyInventory = { barWeightKg: 10, platePairs: [] }
      const summary = formatPlateLoadoutSummary(20, emptyInventory)
      expect(summary).toEqual({
        text: '≈ 10 kg (-10) · Sin discos',
        isExact: false,
        belowBarWeight: false,
        achievedWeightKg: 10,
        deltaKg: -10,
      })
    })
  })

  describe('plate pair immutable mutators', () => {
    const initial: PlatePair[] = [
      { weightKg: 2.5, pairs: 2 },
      { weightKg: 10, pairs: 1 },
      { weightKg: 5, pairs: 2 },
    ]

    it('updatePlatePairCount updates count immutably, clamps >= 0, and sorts descending', () => {
      const updated = updatePlatePairCount(initial, 5, 4)
      expect(updated).toEqual([
        { weightKg: 10, pairs: 1 },
        { weightKg: 5, pairs: 4 },
        { weightKg: 2.5, pairs: 2 },
      ])
      expect(initial[2].pairs).toBe(2)

      const clamped = updatePlatePairCount(initial, 10, -3)
      expect(clamped.find((p) => p.weightKg === 10)?.pairs).toBe(0)
    })

    it('addOrMergePlatePair adds a new weight sorted descending and merges duplicates', () => {
      const added = addOrMergePlatePair(initial, 1.25, 2)
      expect(added).toEqual([
        { weightKg: 10, pairs: 1 },
        { weightKg: 5, pairs: 2 },
        { weightKg: 2.5, pairs: 2 },
        { weightKg: 1.25, pairs: 2 },
      ])

      const merged = addOrMergePlatePair(added, 5, 1)
      expect(merged.find((p) => p.weightKg === 5)?.pairs).toBe(3)
      expect(merged).toHaveLength(4)
    })

    it('addOrMergePlatePair ignores invalid weights or non-positive pairs', () => {
      expect(addOrMergePlatePair(initial, 0, 1)).toEqual([
        { weightKg: 10, pairs: 1 },
        { weightKg: 5, pairs: 2 },
        { weightKg: 2.5, pairs: 2 },
      ])
      expect(addOrMergePlatePair(initial, -2.5, 1)).toEqual([
        { weightKg: 10, pairs: 1 },
        { weightKg: 5, pairs: 2 },
        { weightKg: 2.5, pairs: 2 },
      ])
      expect(addOrMergePlatePair(initial, 1.25, 0)).toEqual([
        { weightKg: 10, pairs: 1 },
        { weightKg: 5, pairs: 2 },
        { weightKg: 2.5, pairs: 2 },
      ])
    })

    it('removePlatePair removes target weight immutably and keeps descending order', () => {
      const next = removePlatePair(initial, 5)
      expect(next).toEqual([
        { weightKg: 10, pairs: 1 },
        { weightKg: 2.5, pairs: 2 },
      ])
      expect(initial).toHaveLength(3)
    })
  })

  describe('buildRecalibrationPreview', () => {
    it('delegates to domain Epley + TM rounding rules', () => {
      const preview90 = buildRecalibrationPreview(60, 5, 0.9, 2.5)
      expect(preview90).toEqual({
        estimated1RmKg: 70,
        suggestedTmKg: 62.5,
        tmRatio: 0.9,
      })

      const preview85 = buildRecalibrationPreview(60, 5, 0.85, 0.5)
      expect(preview85).toEqual({
        estimated1RmKg: 70,
        suggestedTmKg: 59.5,
        tmRatio: 0.85,
      })
    })

    it('returns zeros for invalid weight or reps', () => {
      expect(buildRecalibrationPreview(0, 5, 0.9, 2.5)).toEqual({
        estimated1RmKg: 0,
        suggestedTmKg: 0,
        tmRatio: 0.9,
      })
      expect(buildRecalibrationPreview(60, 0, 0.85, 2.5)).toEqual({
        estimated1RmKg: 0,
        suggestedTmKg: 0,
        tmRatio: 0.85,
      })
    })
  })
})
