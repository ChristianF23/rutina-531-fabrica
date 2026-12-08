# Spec — T10: Tema Darth Vader / Clásico Azul y Rangos de la Fuerza (`src/ui` + CSS)

## 1. Objetivo
Dar personalidad visual a la PWA con una paleta inspirada en **Darth Vader** (negro obsidiana, grafito/acero y acento rojo sable láser) como tema por defecto cumpliendo contraste WCAG AA, un selector persistente para volver al tema **Clásico Azul** cuando el usuario quiera, y rangos de nivel inspirados en la Fuerza.

## 2. Alcance
### Incluido
- Rangos de la Fuerza en `src/ui/gamification-view.ts` + tests en `src/ui/gamification-view.test.ts`:
  - `getForceRankTitle(level)`: `Iniciado` (1–2), `Aprendiz` (3–4), `Caballero` (5–7), `Maestro` (8–10), `Señor Oscuro` (11+).
  - Exposición de `rankTitle` en `XpLevelProgress` y despliegue sutil en `SessionScreen.tsx` y `GamificationPanel.tsx`.
- Sistema de temas por variables CSS en `src/index.css` y `src/App.css`:
  - Tema por defecto `vader` (`:root` / `[data-theme='vader']`) con contraste WCAG AA en texto, botones primarios, pestañas activas, alertas y chips.
  - Tema alternativo `classic` (`:root[data-theme='classic']`) restaurando la paleta azul original.
  - Eliminación de acentos azules hardcodeados en `src/App.css` a favor de variables semánticas (`--accent-bg`, `--accent-shadow`, `--on-accent`, `--bg-glow`).
- Selector táctil (`>= 44px`) y persistente en `src/ui/SessionScreen.tsx` (guardado en `AppPreferences.theme` vía `savePreferences` y sincronizado con `document.documentElement.dataset.theme` y `<meta name="theme-color">`).
- Actualización de `<meta name="theme-color">` inicial en `index.html`.

### Fuera de alcance (NO implementar aquí)
- Cambios en fórmulas de `src/domain/` o migraciones de esquema en `src/storage/`.

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** `AppTheme`, `AppPreferences`.
- **Persistencia (`src/storage/`):** `getPreferences`, `savePreferences`.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T10-vader-theme-ranks.md`
- Modificar:
  - `index.html`
  - `vite.config.ts`
  - `src/index.css`
  - `src/App.css`
  - `src/ui/gamification-view.ts`
  - `src/ui/gamification-view.test.ts`
  - `src/ui/GamificationPanel.tsx`
  - `src/ui/SessionScreen.tsx`

## 5. Criterios de aceptación
1. La app inicia con el tema Darth Vader por defecto con contraste WCAG AA en todos los componentes (V1 y V2).
2. El usuario puede alternar entre **Darth Vader** y **Clásico Azul** con un toque y la preferencia persiste en IndexedDB y respaldos JSON.
3. Los rangos de la Fuerza (`Iniciado` → `Señor Oscuro`) se calculan determinísticamente con pruebas unitarias en Vitest y se muestran en el encabezado y panel de Progreso.
4. `powershell -ExecutionPolicy Bypass -File ./scripts/factory-gate.ps1 -Full -Task T10` pasa en verde (`exit code 0`).
