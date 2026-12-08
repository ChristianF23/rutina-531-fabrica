# Spec — T9: Coach 5/3/1 Local-First y Metas de Ciclo (`src/domain` + `src/ui`)

## 1. Objetivo
Incorporar un Coach 5/3/1 100% offline y determinista que evalúe tendencias de AMRAP para orientar ajustes de Training Max y recomiende asistencia compatible con el equipo real del usuario, junto con una tarjeta editable de Metas de Ciclo y premio personal.

## 2. Alcance
### Incluido
- Motor puro en `src/domain/coach.ts` + tests en `src/domain/coach.test.ts` (100% libre de DOM, React y Dexie):
  - `evaluateLiftTmAdvice(profile, sessions)`: analiza el historial de semanas 1–3 del levantamiento y clasifica la recomendación (`increase_aggressive`, `increase_standard`, `maintain`, `deload_or_reduce`) con delta y TM sugerido.
  - `recommendAssistanceByEquipment(lift, equipment)`: recomienda ejercicios de asistencia 5/3/1 (empuje, tracción, piernas/core) filtrados según `EquipmentInventory`.
  - `evaluateCycleGoalProgress(goal, sessions, gamification)`: calcula avance de sesiones del ciclo (ej. `X/16`), cumplimiento de metas de 1RM por levantamiento y estado del hito/premio personal.
- Componente `src/ui/CoachPanel.tsx`:
  - Tarjeta **Meta del Ciclo** con barra de progreso de sesiones, objetivos de 1RM, estado del premio personal y editor en línea para modificar la meta/premio.
  - Tarjeta **Coach 5/3/1 (Offline)** mostrando el diagnóstico de TM para el levantamiento activo y las recomendaciones de asistencia adaptadas al equipo disponible.
- Integración en `src/ui/SessionScreen.tsx` (carga y guardado de `CycleGoal`) y estilos en `src/App.css`.

### Fuera de alcance (NO implementar aquí)
- Llamadas a APIs externas o IA en la nube (100% local-first).
- Temporizador de sesión (`T7`).
- Tema Darth Vader / Clásico Azul (`T10`).

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** `rules.ts` (`shouldSuggestTmRecalibration`, `roundToIncrement`, `estimateEpley1Rm`), `types.ts` (`LiftProfile`, `WorkoutSession`, `EquipmentInventory`, `CycleGoal`, `GamificationProfile`).
- **Persistencia (`src/storage/`):** `getCycleGoal`, `saveCycleGoal`.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T9-coach-cycle-goals.md`
  - `src/domain/coach.ts`
  - `src/domain/coach.test.ts`
  - `src/ui/CoachPanel.tsx`
- Modificar:
  - `src/ui/SessionScreen.tsx`
  - `src/App.css`

## 5. Criterios de aceptación
1. `src/domain/coach.ts` pasa la guarda de pureza del gate (sin DOM, React ni Dexie) y es 100% determinista.
2. Las recomendaciones de asistencia respetan estrictamente las banderas de `EquipmentInventory`.
3. El usuario puede editar y guardar su meta de ciclo y premio personal, viendo el avance real de sesiones y 1RM.
4. Pruebas unitarias en `src/domain/coach.test.ts` cubren todas las ramas de TM, filtrado por equipo y avance de meta.
5. `npm run gate` pasa en verde (`exit code 0`).
