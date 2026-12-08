# Spec — T5: Modelo de Datos V2 (`src/domain` + `src/storage`)

## 1. Objetivo
Extender el dominio puro y la capa de persistencia local-first para soportar las capacidades de V2: inventario de equipo y calculadora de discos, recalibración desde un ciclo previo, tiempos de sesión/bloques, metas de ciclo y preferencias de tema, manteniendo 100% de retrocompatibilidad con respaldos JSON v1 y la base IndexedDB v1.

## 2. Alcance
### Incluido
- Nuevos tipos puros en `src/domain/types.ts`:
  - `PlatePair`, `EquipmentInventory`, `PlateLoadoutResult`.
  - `RecalibrationResult`.
  - `SessionBlockKey`, `BlockDurationsSec` y campos opcionales `durationSec` / `blockDurationsSec` en `WorkoutSession`.
  - `CycleGoal`, `AppTheme` (`'vader' | 'classic'`), `AppPreferences`.
  - Campos opcionales V2 en `BackupSnapshot` (`equipment`, `cycleGoals`, `preferences`).
- Nuevas funciones puras y deterministas en `src/domain/rules.ts`:
  - `calculatePlateLoadout(targetWeightKg, inventory)`: calcula el desglose óptimo de discos por lado respetando el inventario disponible, peso de barra y diferencia residual (`deltaKg`, `isExact`, `belowBarWeight`).
  - `recalibrateProfileFromCycle(weightKg, reps, options)`: estima 1RM (Epley) y sugiere nuevo `tm_kg` redondeado al incremento configurado.
- Semillas V2 en `src/storage/seed-routine.ts`:
  - `createDefaultEquipmentInventory`, `createDefaultCycleGoal`, `createDefaultPreferences`.
- Migración de almacenamiento en `src/storage/db.ts`:
  - Dexie `version(2)` agregando tablas `equipment`, `cycleGoals` y `preferences` sin romper `version(1)`.
  - Extensión de `StorageBackend` (Dexie e in-memory con rollback atómico) y `StorageRepository` (lectura/escritura de equipo, metas de ciclo y preferencias; `ensureSeedData` idempotente).
  - `BACKUP_SCHEMA_VERSION = 2` con validación estricta y soporte retrocompatible al importar respaldos `schemaVersion: 1`.
- Pruebas unitarias en Vitest (`src/domain/rules.test.ts` y `src/storage/db.test.ts`).

### Fuera de alcance (NO implementar aquí)
- Pantallas o componentes React (`T6`–`T10`).
- Motor de recomendaciones del Coach 5/3/1 (`T9`).
- Estilos CSS del tema Darth Vader / Clásico Azul (`T10`).

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** 100% puro, determinista, sin dependencias de React, DOM ni Dexie.
- **Persistencia (`src/storage/`):** consume tipos y fórmulas de `src/domain/` sin duplicarlas.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T5-v2-data-model.md`
- Modificar:
  - `src/domain/types.ts`
  - `src/domain/rules.ts`
  - `src/domain/rules.test.ts`
  - `src/storage/seed-routine.ts`
  - `src/storage/db.ts`
  - `src/storage/db.test.ts`

## 5. Criterios de aceptación
1. `calculatePlateLoadout` calcula combinaciones exactas y aproximaciones más cercanas respetando `barWeightKg` y la cantidad de pares disponibles; maneja bordes (peso <= barra, inventario vacío, pesos inválidos).
2. `recalibrateProfileFromCycle` calcula 1RM estimado y `suggestedTmKg` usando `estimateEpley1Rm` y `roundToIncrement`.
3. `ensureSeedData` siembra equipo, meta de ciclo 1 y preferencias de forma idempotente sin sobreescribir ediciones del usuario.
4. `exportBackupJson` exporta `schemaVersion: 2` con todas las entidades y `importBackupJson` restaura atómicamente tanto respaldos v2 como respaldos v1 retrocompatibles, haciendo rollback en caso de error.
5. `powershell -ExecutionPolicy Bypass -File ./scripts/factory-gate.ps1 -Full -Task T5` pasa en verde (`exit code 0`).
