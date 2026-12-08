---
name: factory-531
description: Playbook de fábrica de software v2 (inspirado en zazencodes-season-3) para ejecutar tareas T2–T4 de rutina-531-fabrica en Windows con el ciclo Spec -> Build -> Gate Determinista -> Review -> Close.
---

# Factory 531 — Ciclo Operativo v2

Usa este skill cada vez que se ejecute una tarea del plan (`T2`, `T3`, `T4` o mejoras posteriores) en `rutina-531-fabrica`.

## Flujo Obligatorio: `Intake → Spec → Worktree → Build → Gate → Review → PR & Close`

### 0. Intake y Aislamiento (GitHub Issues + Worktrees)
- Si se trabaja con GitHub Issues, consulta la cola lista con:
  ```powershell
  npm run factory:gh -- -Action intake
  ```
- Crea una rama y worktree aislado para la tarea en `.worktrees/`:
  ```powershell
  npm run factory:worktree -- -Action create -Name t2-session-ui -Issue 1
  ```

### 1. Spec (Contrato antes de tocar código)
- Lee `AGENTS.md`, `docs/factory-plan.md` y la spec correspondiente en `docs/specs/T<N>-*.md`.
- Si la spec no existe, créala usando `docs/specs/TEMPLATE.md` y pide confirmación breve del alcance y archivos antes de editar código.
- Verifica que el alcance respete la separación estricta:
  - `src/domain/`: 100% puro y determinista.
  - `src/storage/`: Dexie/IndexedDB, semillas y respaldos JSON.
  - `src/ui/`: React mobile-first (consume `domain` y `storage`, nunca duplica fórmulas).

### 2. Build (Implementación acotada)
- Implementa **únicamente** los archivos y requisitos definidos en la spec activa.
- Respeta siempre `verbatimModuleSyntax: true` (`import type`), `erasableSyntaxOnly: true` (sin `enum` ni *parameter properties*), UTF-8 sin BOM y PowerShell 5.1 en Windows.
- Acompaña la lógica nueva con pruebas unitarias en Vitest.

### 3. Gate Determinista (Sin LLM — fallo rápido)
- Ejecuta el gate único en PowerShell antes de cualquier revisión:
  ```powershell
  npm run gate
  ```
- Para cierre de tarea o cambios de build/PWA, ejecuta el gate completo:
  ```powershell
  powershell -ExecutionPolicy Bypass -File ./scripts/factory-gate.ps1 -Full
  ```
- Si falla cualquier paso (pureza de `src/domain/`, `tsc`, `vitest`, `oxlint` o `build`), corrige y vuelve a correr el gate hasta obtener `exit code 0`. **No invoques revisores si el gate está en rojo.**

### 4. Review en Paralelo (Subagentes de solo lectura)
Una vez que el Gate esté en verde, lanza hasta 2 subagentes `research` en paralelo para auditar el diff/archivos modificados:
1. **Code & Architecture Reviewer:** verifica cumplimiento de la spec, `verbatimModuleSyntax`, `erasableSyntaxOnly`, separación `domain`/`storage`/`ui`, manejo de errores y cobertura de tests.
2. **Mobile UX & 5/3/1 Reviewer** (obligatorio en tareas con UI): verifica ergonomía táctil móvil (botones >= 44px, flujo rápido en gimnasio), claridad de AMRAP/FSL/asistencia/opcionales y ausencia de fórmulas duplicadas en `src/ui/`.

Si algún reviewer reporta hallazgos bloqueantes, aplica los ajustes, re-ejecuta `npm run gate` y confirma que vuelve a pasar en verde.

### 5. PR y Close (Cierre y Trazabilidad)
- Marca únicamente la tarea completada (`[x]`) en `docs/factory-plan.md` y actualiza el tablero Kanban:
  ```powershell
  npm run factory:board -- -Action move -Task T2 -Phase done -Note "Completada y validada"
  ```
- Si se trabaja con GitHub, abre el Pull Request (ejecuta `npm run gate`, hace `git push` y enlaza `Closes #<issue>`):
  ```powershell
  npm run factory:gh -- -Action pr -Title "feat(ui): T2 flujo de sesion movil" -Issue 1 -SpecPath "docs/specs/T2-session-ui.md"
  ```
- Una vez aprobado y mergeado por el humano, limpia el worktree:
  ```powershell
  npm run factory:worktree -- -Action remove -Name t2-session-ui -Issue 1 -DeleteBranch
  ```
- Entrega un resumen conciso con: archivos creados/modificados, resultado de `npm run gate` y principales observaciones resueltas en Review.
