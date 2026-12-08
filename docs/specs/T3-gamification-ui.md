# Spec — T3: Gamificación y Progreso (`src/ui`)

## 1. Objetivo
Añadir a la app móvil la experiencia de gamificación y seguimiento de progreso 5/3/1: barra de XP y nivel, racha actual/mejor racha, insignias desbloqueadas, estimación de 1RM por levantamiento y aviso claro cuando las repeticiones AMRAP sugieran subir el TM.

## 2. Alcance
### Incluido
- Barra compacta de nivel/XP y racha en cabecera + navegación móvil en 2 vistas (`Sesión` | `Progreso`) para no recargar el flujo rápido de entrenamiento.
- Panel de **Progreso y Gamificación** (`src/ui/GamificationPanel.tsx`):
  - Barra visual de progreso de XP hacia el siguiente nivel (`role="progressbar"`), nivel actual y XP restante (calculado usando `XP_PER_LEVEL` y `calculateLevelFromXp` de `src/domain/rules.ts`).
  - Métricas de constancia: racha actual, mejor racha, sesiones completadas y fecha de última sesión.
  - Estimación de **1RM (Epley)**: mejores 1RM históricos por levantamiento (`Deadlift`, `Press banca`, `Sentadilla`, `Press militar`) + 1RM estimado en vivo del borrador activo.
  - Galería de **Insignias** combinando `BADGE_CATALOG` con `gamification.unlockedBadges` (mostrando desbloqueadas con fecha y pendientes con criterio).
- Aviso contextual de **recalibración de TM** en la vista de sesión cuando `shouldSuggestTmRecalibration(week, topSetReps)` sea `true` (S1 `>= 10`, S2 `>= 8`, S3 `>= 6`, nunca en S4 deload), con acceso rápido para editar RM/TM.
- Sincronización inmediata del estado de gamificación al cargar (`ensureSeedData`), al guardar sesión (`saveWorkoutSession`) y al restaurar un respaldo JSON (`importBackupJson` + `getGamificationProfile`).

### Fuera de alcance (NO implementar aquí)
- Configuración PWA, manifiesto, iconos instalables y service worker (**corresponde a T4**).
- Modificar fórmulas o reglas puras en `src/domain/rules.ts` (se consumen sin duplicación).

## 3. Contratos y dependencias
- **Dominio (`src/domain/types.ts` y `src/domain/rules.ts`):**
  - `LIFT_NAMES`, `Badge`, `BadgeId`, `GamificationProfile`, `LiftName`, `WeekNumber`
  - `BADGE_CATALOG`, `TM_RECALIBRATION_MIN_REPS`, `XP_PER_LEVEL`, `calculateLevelFromXp`, `shouldSuggestTmRecalibration`
- **Persistencia (`src/storage/db.ts`):**
  - `ensureSeedData`, `getGamificationProfile`, `saveWorkoutSession`, `importBackupJson`

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T3-gamification-ui.md`
  - `src/ui/gamification-view.ts`
  - `src/ui/gamification-view.test.ts`
  - `src/ui/GamificationPanel.tsx`
- Modificar:
  - `src/ui/SessionScreen.tsx`
  - `src/App.css`
  - `docs/factory-plan.md` (marcar T3 `[x]` solo al pasar Gate y Review)

## 5. Criterios de aceptación
1. La barra de XP/nivel muestra nivel, XP acumulado, progreso porcentual dentro del nivel actual y XP faltante usando `XP_PER_LEVEL` y `calculateLevelFromXp`.
2. Se visualizan racha actual, mejor racha, sesiones completadas, galería de las 8 insignias (desbloqueadas y pendientes) y mejores 1RM estimados por levantamiento.
3. Cuando las repeticiones AMRAP completadas superan el umbral de `shouldSuggestTmRecalibration`, aparece el aviso de sugerencia de subida de TM (y nunca aparece en semana 4 deload ni cuando la serie AMRAP no está marcada).
4. Al guardar una sesión o restaurar un respaldo JSON, los datos de gamificación se refrescan inmediatamente en pantalla.
5. Pruebas en Vitest cubren progreso de XP/nivel, catálogo de insignias, resumen de 1RM y detección de recalibración de TM.
6. `scripts/factory-gate.ps1 -Full -Task T3` pasa en verde (`exit code 0`).
