# Spec — T8: Historial de Sesiones y Gráficos SVG (`src/ui`)

## 1. Objetivo
Mostrar el historial cronológico de sesiones guardadas filtrable por levantamiento y visualizar el progreso mediante gráficos SVG livianos sin dependencias externas (1RM estimado, repeticiones AMRAP y duración de sesión).

## 2. Alcance
### Incluido
- Helpers puros de vista y geometría SVG en `src/ui/history-view.ts` + tests en `src/ui/history-view.test.ts`:
  - Filtrado por levantamiento (`'all' | LiftName`) y ordenamiento cronológico (ascendente para gráficos, descendente para listado).
  - Generación determinista de puntos SVG (`viewBox` fijo) para series de 1RM estimado, reps AMRAP (semanas 1–3) y duración total en minutos.
  - Formateo legible de duración (`mm:ss` / `X min`) y resumen del filtro activo.
- Componente `src/ui/HistoryPanel.tsx`:
  - Filtros táctiles por levantamiento (`Todos`, `Deadlift`, `Press banca`, `Sentadilla`, `Press militar`).
  - Selector de métrica gráfica (`1RM est.`, `Reps AMRAP`, `Duración`) con gráfico SVG accesible (`role="img"`, `aria-label`), valores mínimo/máximo y estado vacío claro cuando hay < 2 puntos.
  - Lista cronológica de sesiones con tarjetas expandibles (`<details>`) mostrando fecha, ciclo/semana, TM, 1RM est., AMRAP, XP, duración (si existe) y notas.
- Integración en `src/ui/SessionScreen.tsx` dentro de la pestaña `Progreso` y estilos en `src/App.css`.

### Fuera de alcance (NO implementar aquí)
- Edición de equipo/discos (`T6`).
- Cronómetro en vivo durante la sesión (`T7`).
- Coach 5/3/1 y metas de ciclo (`T9`).
- Tema Darth Vader (`T10`).

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** `LIFT_NAMES`, `LiftName`, `WorkoutSession`.
- **Persistencia (`src/storage/`):** `getSessions`.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T8-history-svg-charts.md`
  - `src/ui/history-view.ts`
  - `src/ui/history-view.test.ts`
  - `src/ui/HistoryPanel.tsx`
- Modificar:
  - `src/ui/SessionScreen.tsx`
  - `src/App.css`

## 5. Criterios de aceptación
1. El historial lista las sesiones guardadas ordenadas de la más reciente a la más antigua y se filtra por levantamiento.
2. Los gráficos SVG renderizan curvas y puntos precisos sin librerías externas, manejando 0, 1 o múltiples sesiones sin `NaN` ni desbordes.
3. Las sesiones sin `durationSec` (ej. sesiones V1) se muestran limpiamente sin errores.
4. Pruebas unitarias en `src/ui/history-view.test.ts` cubren filtrado, ordenamiento, coordenadas SVG y bordes.
5. `npm run gate` pasa en verde (`exit code 0`).
