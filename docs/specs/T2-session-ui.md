# Spec — T2: Flujo de Sesión Móvil (`src/ui`)

## 1. Objetivo
Construir la pantalla principal mobile-first para ejecutar y registrar una sesión 5/3/1 de forma rápida con una mano: seleccionar levantamiento/ciclo/semana, marcar calentamiento, series principales (con registro de repeticiones AMRAP), FSL, asistencia, vuelta a la calma, notas y guardar en IndexedDB.

## 2. Alcance
### Incluido
- Inicialización local automática vía `ensureSeedData()` al abrir la app.
- Selector rápido de levantamiento (`Deadlift`, `Press banca`, `Sentadilla`, `Press militar`), ciclo y semana (`1`–`4`), mostrando `rm_kg` y `tm_kg` del perfil activo (con edición rápida de `tm_kg` / `rm_kg` si se requiere).
- Cálculo en tiempo real de calentamiento, series principales y FSL usando `buildSessionPrescription` de `src/domain/rules.ts` (nunca fórmulas duplicadas en UI).
- Checklist táctil rápido (botones grandes >= 44px) para marcar series completadas de:
  - Calentamiento (`warmupSets`)
  - Series principales (`mainSets`) con control rápido `+` / `-` o input numérico para repeticiones reales de la última serie AMRAP (`topSetReps`)
  - First Set Last (`fslSets`, oculto en semana 4 deload cuando la prescripción no trae FSL)
  - Asistencia (`assistance`) cargada desde `createAssistanceTemplate(lift)`, diferenciando peso corporal, isométricos (segundos) y ejercicios opcionales
  - Vuelta a la calma (`cooldownDone` + `cooldownNotes`) y notas generales (`notes`)
- Botón principal **"Guardar sesión"** que persiste mediante `saveWorkoutSession` de `src/storage/db.ts` y muestra confirmación breve con el XP ganado y el 1RM estimado de la sesión.
- Acceso básico a **Exportar / Importar respaldo JSON** (opcional si encaja limpio en cabecera/pie, usando `exportBackupJson` / `importBackupJson`).

### Fuera de alcance (NO implementar aquí)
- Panel completo de gamificación, barra visual de XP/nivel, racha detallada, galería de insignias y aviso visual de recalibración de TM (**corresponde a T3**).
- Configuración PWA, manifiesto, iconos instalables y service worker (**corresponde a T4**).

## 3. Contratos y dependencias
- **Dominio (`src/domain/types.ts` y `src/domain/rules.ts`):**
  - `LIFT_NAMES`, `LiftName`, `LiftProfile`, `WeekNumber`, `CompletedSetEntry`, `AssistanceExerciseLog`, `WorkoutSession`
  - `buildSessionPrescription`, `estimateEpley1Rm`, `calculateSessionXp`
- **Persistencia (`src/storage/db.ts` y `src/storage/seed-routine.ts`):**
  - `ensureSeedData`, `getProfiles`, `saveProfile`, `saveWorkoutSession`
  - `createAssistanceTemplate`

## 4. Archivos permitidos
- Crear:
  - `src/ui/SessionScreen.tsx` (y subcomponentes pequeños si ayudan a legibilidad, p. ej. `src/ui/SetChecklist.tsx`, `src/ui/AssistanceChecklist.tsx`)
  - `src/ui/session-draft.ts` (helpers puros para armar/actualizar el borrador de `WorkoutSession` en UI + tests)
  - `src/ui/session-draft.test.ts` (pruebas Vitest del estado de sesión sin depender de navegador)
- Modificar:
  - `src/App.tsx`
  - `src/App.css` y/o `src/index.css` (estilos mobile-first limpios y de alto contraste)
  - `docs/factory-plan.md` (marcar T2 `[x]` solo al pasar Gate y Review)

## 5. Criterios de aceptación
1. Al abrir la app, se cargan los 4 levantamientos desde Dexie (`ensureSeedData`) sin errores y se muestra la prescripción exacta para el levantamiento/semana activos.
2. Cambiar de levantamiento o semana recalcula inmediatamente pesos y series (y oculta FSL en semana 4).
3. El usuario puede marcar series, ajustar repeticiones AMRAP, marcar asistencia (peso corporal, isométricos, opcionales), activar vuelta a la calma, escribir notas y guardar la sesión en IndexedDB.
4. Ninguna fórmula de 5/3/1 o gamificación está duplicada en `src/ui/`.
5. Pruebas en Vitest cubren la construcción del borrador de sesión, actualización de sets/AMRAP y armado de `WorkoutSession`.
6. `npm run gate` pasa en verde (`exit code 0`).
