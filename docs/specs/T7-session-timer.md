# Spec — T7: Temporizador de Sesión, Bloques y Descanso (`src/ui`)

## 1. Objetivo
Proveer un temporizador compacto y persistente durante la sesión 5/3/1 que mida el tiempo total, registre automáticamente cuánto toma cada bloque (`warmup`, `main`, `fsl`, `assistance`, `cooldown`) y ofrezca una cuenta regresiva de descanso entre series con aviso suave (vibración/tono), guardando las duraciones en `WorkoutSession`.

## 2. Alcance
### Incluido
- Máquina de estado pura del temporizador en `src/ui/session-timer.ts` + tests en `src/ui/session-timer.test.ts`:
  - Cronómetro total (inicio automático al marcar la primera serie o inicio/pausa manual).
  - Registro automático por bloque al cambiar entre calentamiento, series principales, FSL, asistencia y vuelta a la calma.
  - Cuenta regresiva de descanso (`60s`, `90s`, `120s`, `180s`) con cancelación y detección de finalización.
  - Extracción de `{ durationSec, blockDurationsSec }` para persistir en `WorkoutSession`.
- Componente `src/ui/SessionTimerBar.tsx`:
  - Barra compacta móvil con cronómetro total, botón Iniciar/Pausar, bloque activo con desglose desplegable y botones rápidos de descanso.
  - Al finalizar el descanso, dispara aviso suave (tono Web Audio y/o `navigator.vibrate`) respetando `AppPreferences` (`soundEnabled`, `vibrationEnabled`).
- Integración en `src/ui/session-draft.ts` (`durationSec`/`blockDurationsSec` opcionales al construir `WorkoutSession`), `src/ui/SessionScreen.tsx` y estilos en `src/App.css`.

### Fuera de alcance (NO implementar aquí)
- Coach 5/3/1 y metas de ciclo (`T9`).
- Tema Darth Vader / Clásico Azul (`T10`).

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** `SessionBlockKey`, `BlockDurationsSec`, `AppPreferences`, `WorkoutSession`.
- **Persistencia (`src/storage/`):** `getPreferences`, `saveWorkoutSession`.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T7-session-timer.md`
  - `src/ui/session-timer.ts`
  - `src/ui/session-timer.test.ts`
  - `src/ui/SessionTimerBar.tsx`
- Modificar:
  - `src/ui/session-draft.ts`
  - `src/ui/SessionScreen.tsx`
  - `src/App.css`

## 5. Criterios de aceptación
1. El cronómetro total inicia automáticamente al marcar la primera serie o manualmente, y permite pausar/reanudar sin perder tiempo acumulado.
2. El cambio de bloque acumula segundos correctamente en `blockDurationsSec` y se guarda en `WorkoutSession` al pulsar Guardar sesión.
3. La cuenta regresiva de descanso soporta `60s`/`90s`/`120s`/`180s`, se puede cancelar y avisa suavemente al llegar a `0`.
4. Pruebas unitarias en `src/ui/session-timer.test.ts` cubren todos los estados y bordes.
5. `npm run gate` pasa en verde (`exit code 0`).
