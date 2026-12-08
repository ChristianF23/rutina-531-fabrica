# Factory Plan — App 5/3/1 Local-First

## Estado de Tareas
- [x] **T0 — Base de Dominio, Reglas de Fábrica y Pruebas:** Proyecto listo en Windows, `AGENTS.md`, `src/domain/types.ts`, `src/domain/rules.ts` y `src/domain/rules.test.ts` en verde.
- [x] **T1 — Persistencia Local y Respaldos (`src/storage`):** Base local (Dexie/IndexedDB), carga inicial de ejemplo basada en `Rutina_531` y exportar/importar JSON + tests.
- [ ] **T2 — Flujo de Sesión Móvil (`src/ui`):** Pantalla principal rápida para seleccionar levantamiento/ciclo/semana, marcar calentamiento, series, FSL, asistencia y guardar sesión.
- [ ] **T3 — Gamificación y Progreso (`src/ui`):** Barra de XP/nivel, racha, insignias desbloqueadas, estimación de 1RM y aviso cuando las repeticiones sugieran subir TM.
- [ ] **T4 — PWA Offline y Pulido (`vite.config.ts` / `public`):** Configuración PWA instalable en el celular, verificación de tipos (`tsc --noEmit`), tests (`vitest run`) y lint (`oxlint`).
