# Factory Plan — App 5/3/1 Local-First

## Estado de Tareas
- [x] **T0 — Base de Dominio, Reglas de Fábrica y Pruebas:** Proyecto listo en Windows, `AGENTS.md`, `src/domain/types.ts`, `src/domain/rules.ts` y `src/domain/rules.test.ts` en verde.
- [x] **T1 — Persistencia Local y Respaldos (`src/storage`):** Base local (Dexie/IndexedDB), carga inicial de ejemplo basada en `Rutina_531` y exportar/importar JSON + tests.
- [x] **T2 — Flujo de Sesión Móvil (`src/ui`):** Pantalla principal rápida para seleccionar levantamiento/ciclo/semana, marcar calentamiento, series, FSL, asistencia y guardar sesión.
- [x] **T3 — Gamificación y Progreso (`src/ui`):** Barra de XP/nivel, racha, insignias desbloqueadas, estimación de 1RM y aviso cuando las repeticiones sugieran subir TM.
- [x] **T4 — PWA Offline y Pulido (`vite.config.ts` / `public`):** Configuración PWA instalable en el celular, verificación de tipos (`tsc --noEmit`), tests (`vitest run`) y lint (`oxlint`).

## Estado de Tareas — V2 (Roadmap desde `docs/wishlist.md`)
- [x] **T5 — Modelo de Datos V2 (`src/domain` + `src/storage`):** Inventario de equipo/discos, calculadora de discos, recalibración desde ciclo previo, tiempos de sesión/bloque, metas de ciclo, preferencias de tema y migración Dexie/Backup v2 retrocompatible + tests.
- [x] **T6 — Mi Equipo, Calculadora de Discos y Recalibración Inicial (`src/ui`):** Pantalla editable de equipo/discos, desglose de discos por serie y asistente de recalibración desde ciclo previo.
- [x] **T7 — Temporizador de Sesión, Bloques y Descanso (`src/ui`):** Cronómetro total, tiempos automáticos por bloque y cuenta regresiva de descanso con vibración/tono suave guardados en `WorkoutSession`.
- [x] **T8 — Historial de Sesiones y Gráficos SVG (`src/ui`):** Historial filtrable por levantamiento y gráficos SVG livianos de 1RM estimado, reps AMRAP y duración de sesión.
- [x] **T9 — Coach 5/3/1 Local-First y Metas de Ciclo (`src/domain` + `src/ui`):** Coach determinista offline basado en equipo + historial AMRAP y tarjeta de metas de ciclo con premio/hito personal editable.
- [x] **T10 — Tema Darth Vader / Clásico Azul y Rangos de la Fuerza (`src/ui` + CSS):** Paleta Darth Vader por defecto con contraste WCAG AA, selector persistente de tema y rangos de nivel inspirados en la Fuerza.
