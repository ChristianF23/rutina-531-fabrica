# Archivo de Especificaciones — Rutina 5/3/1 (V1 y V2)

Resumen ejecutivo de las especificaciones completadas y cerradas. El detalle original por tarea permanece en el historial de Git; `docs/specs/` se reserva únicamente para `TEMPLATE.md` y tareas activas.

---

## V1 — Base PWA Local-First (`T0`–`T4`)

- **T0 — Base de Dominio y Reglas (`src/domain/`):** Tipos puros 5/3/1 (`Deadlift`, `Press banca`, `Sentadilla`, `Press militar`, semanas 1–4, calentamiento, series principales, AMRAP, FSL, asistencia y gamificación) + reglas deterministas (`roundToIncrement`, `estimateEpley1Rm`, `buildSessionPrescription`, `shouldSuggestTmRecalibration`, `calculateSessionXp`, `evaluateBadges`).
- **T1 — Persistencia Local y Respaldos (`src/storage/`):** Base IndexedDB vía Dexie (`Rutina531Database` v1), semillas iniciales (`Rutina_531`), cálculo automático de 1RM/XP/racha/insignias al guardar sesión y respaldo atómico JSON (`exportBackupJson` / `importBackupJson`) con validación y rollback.
- **T2 — Flujo de Sesión Móvil (`src/ui/`):** Pantalla principal rápida (`SessionScreen`, `SetChecklist`, `AssistanceChecklist`, `session-draft.ts`) con selector de levantamiento/ciclo/semana, edición de RM/TM, controles táctiles `>= 44px` y guardado local.
- **T3 — Gamificación y Progreso (`src/ui/`):** Pestaña `Progreso` (`GamificationPanel`, `gamification-view.ts`) con barra de XP/nivel, rachas, mejor 1RM por levantamiento, galería de 8 insignias y alerta contextual de recalibración de TM cuando el AMRAP supera el umbral.
- **T4 — PWA Offline y Pulido (`vite.config.ts`, `public/`, `index.html`):** Manifest PWA instalable en móvil, precaché offline con Workbox (`vite-plugin-pwa`), iconos 192/512 + SVG, `safe-area-inset` y banner de modo sin conexión.

---

## V2 — Equipo, Temporizador, Historial, Coach y Tema Vader (`T5`–`T10`)

- **T5 — Modelo de Datos V2 (`src/domain/` + `src/storage/`):**
  - Tipos `EquipmentInventory`, `PlatePair`, `PlateLoadoutResult`, `RecalibrationResult`, `SessionBlockKey`, `BlockDurationsSec`, `CycleGoal`, `AppTheme` (`'vader' | 'classic'`) y `AppPreferences`.
  - Reglas puras `calculatePlateLoadout` (búsqueda óptima no-greedy respetando barra y pares disponibles) y `recalibrateProfileFromCycle` (1RM Epley + TM sugerido).
  - Migración Dexie `version(2)` (sin romper `version(1)`) y `BACKUP_SCHEMA_VERSION = 2` con importación retrocompatible de respaldos v1.
- **T6 — Mi Equipo, Calculadora de Discos y Recalibración (`src/ui/`):**
  - Pestaña `Equipo` (`EquipmentPanel`, `equipment-view.ts`) para editar peso de barra, pares de discos y accesorios, más asistente guiado **Recalibrar desde ciclo previo** (`85%` / `90%` TM).
  - Desglose compacto de discos por lado en cada serie de `SetChecklist` (exacto, aproximado o menor a barra).
- **T7 — Temporizador de Sesión, Bloques y Descanso (`src/ui/`):**
  - Máquina de estado pura (`session-timer.ts`) y barra persistente (`SessionTimerBar`) con cronómetro total, cambio automático de bloque (`warmup`, `main`, `fsl`, `assistance`, `cooldown`), desglose desplegable y cuenta regresiva de descanso (`60s`/`90s`/`120s`/`180s`) con vibración/tono suave.
  - Persistencia de `durationSec` y `blockDurationsSec` en `WorkoutSession`.
- **T8 — Historial de Sesiones y Gráficos SVG (`src/ui/`):**
  - `HistoryPanel` + `history-view.ts`: filtros por levantamiento, gráficos SVG livianos sin librerías externas (`1RM est.`, `Reps AMRAP`, `Duración`) y tarjetas desplegables cronológicas compatibles con sesiones V1 sin duración.
- **T9 — Coach 5/3/1 Local-First y Metas de Ciclo (`src/domain/` + `src/ui/`):**
  - Motor 100% puro `src/domain/coach.ts`: diagnóstico determinista de TM (`increase_aggressive`, `increase_standard`, `maintain`, `deload_or_reduce`), recomendaciones de asistencia filtradas por `EquipmentInventory` y cálculo de progreso de `CycleGoal`.
  - `CoachPanel` con tarjeta editable de **Meta del Ciclo** (16 sesiones, objetivos de 1RM y premio personal) y panel **Coach 5/3/1 (Offline)**.
- **T10 — Tema Darth Vader / Clásico Azul y Rangos de la Fuerza (`src/ui/` + CSS):**
  - Paleta **Darth Vader** por defecto (obsidiana, grafito, acero y rojo sable láser con contraste WCAG AA) + selector persistente a **Clásico Azul** sincronizado con `data-theme`, `theme-color` y manifest PWA.
  - Rangos de nivel inspirados en la Fuerza (`Iniciado`, `Aprendiz`, `Caballero`, `Maestro`, `Señor Oscuro`).
