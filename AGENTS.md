# AGENTS.md — Fábrica de Software (App 5/3/1 Local-First)

Guía operativa para construir y mantener la PWA Local-First de entrenamiento 5/3/1 en Windows.
Inspirada en un flujo de fábrica por tareas pequeñas (`zazencodes-season-3`): planes breves, separación estricta de responsabilidades, eficiencia de contexto y validación automática en cada entrega.

## Arquitectura del Proyecto

```text
.github/
  ISSUE_TEMPLATE/    # Plantilla de issues de fábrica (etiqueta factory:ready)
  pull_request_template.md
  workflows/         # CI automático en GitHub Actions (factory-gate.yml)
.agents/skills/
  factory-531/       # Playbook operativo v2 (Intake -> Spec -> Worktree -> Build -> Gate -> Review -> PR)
scripts/
  factory-gate.ps1   # Gate determinista en PowerShell (pureza + tsc + vitest + lint)
  factory-worktree.ps1 # Gestión de ramas y git worktrees aislados (.worktrees/)
  factory-gh.ps1     # Integración con GitHub CLI (etiquetas, intake de issues y creación de PRs)
docs/
  factory-plan.md    # Hoja de ruta y estado vivo de tareas (T0–T4)
  specs/             # Especificaciones acotadas por tarea (TEMPLATE.md, T2-*.md, ...)
src/
  domain/            # Tipos puros y reglas de negocio 5/3/1 + gamificación (sin DOM ni IndexedDB)
    types.ts
    rules.ts
    rules.test.ts
  storage/           # Persistencia Local-First con Dexie/IndexedDB, datos iniciales y respaldos JSON
    db.ts
    seed-routine.ts
    db.test.ts
  ui/                # Componentes React mobile-first (consumen domain y storage)
```

### Reglas de Separación de Responsabilidades
- **`src/domain/`** debe permanecer 100% puro y determinista: sin dependencias de React, DOM, `window`, `localStorage` ni Dexie.
- **`src/storage/`** encapsula Dexie/IndexedDB, semillas de rutina y exportación/importación de `BackupSnapshot` en JSON.
- **`src/ui/`** gestiona presentación, estado de pantalla e interacción móvil rápida; toda fórmula o regla vive en `src/domain/`.

## Stack y Convenciones de Código
- **Lenguaje:** TypeScript estricto con `verbatimModuleSyntax: true` y `erasableSyntaxOnly: true`.
  - Usar siempre `import type { ... }` para importaciones solo de tipos.
  - Evitar `enum` y *parameter properties* en constructores; preferir uniones de literales y objetos `as const`.
- **Tests:** Vitest (`import { describe, expect, it } from 'vitest'`).
- **Lint:** Oxlint (`npm run lint`).
- **Persistencia:** Dexie (IndexedDB local-first, sin backend requerido).
- **Dominio 5/3/1:** Levantamientos (`Deadlift`, `Press banca`, `Sentadilla`, `Press militar`), ciclos, semanas `1–4`, `rm_kg` / `tm_kg`, calentamiento, series principales, `fsl`, AMRAP en la última serie principal, asistencia (incluyendo peso corporal, isométricos y opcionales), vuelta a la calma y notas.

## Flujo de Trabajo por Tarea (`Spec → Build → Gate → Review → Close`)
Seguir el playbook en `.agents/skills/factory-531/SKILL.md`:
1. **Spec:** Leer `AGENTS.md`, `docs/factory-plan.md` y la spec en `docs/specs/T<N>-*.md` (crearla con `docs/specs/TEMPLATE.md` si no existe) y listar en pocas líneas qué archivos se crearán o modificarán.
2. **Build:** Resolver únicamente el alcance de la tarea activa (`T2`, `T3`, etc.) con pruebas en Vitest y sin mezclar tareas futuras.
3. **Gate Determinista (antes de revisar):** Ejecutar `npm run gate` (corre guarda de pureza de `src/domain/`, `tsc --noEmit`, `tsc -p tsconfig.app.json --noEmit`, `vitest run` y `oxlint`).
4. **Review:** Auditar cumplimiento de la spec, arquitectura y UX móvil (para tareas UI) antes de cerrar.
5. **Close:** Marcar únicamente la tarea completada (`[x]`) en `docs/factory-plan.md` y entregar un resumen breve.

## Notas para Windows (PowerShell)
- Usar comandos nativos de PowerShell o `npx` directamente sin asumir operadores POSIX (`&&`, `rm -rf`, `grep`).
- Guardar archivos en UTF-8 sin BOM y con saltos de línea consistentes.
- Al escribir texto en archivos desde consola o scripts, evitar secuencias sin escapar (`\t`, `\r`, `\v`) que corrompan rutas o Markdown.
