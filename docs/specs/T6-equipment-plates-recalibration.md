# Spec — T6: Mi Equipo, Calculadora de Discos y Recalibración Inicial (`src/ui`)

## 1. Objetivo
Permitir al usuario configurar su barra, pares de discos y accesorios disponibles en casa/gimnasio, ver automáticamente qué discos cargar por lado en cada serie 5/3/1, y recalibrar sus `rm_kg` / `tm_kg` a partir de marcas logradas en un ciclo previo.

## 2. Alcance
### Incluido
- Helpers puros de vista en `src/ui/equipment-view.ts` + tests en `src/ui/equipment-view.test.ts`:
  - Formateo legible del desglose de discos por lado (`calculatePlateLoadout` de `src/domain/rules.ts`).
  - Mutadores inmutables para editar pares de discos (sumar/restar pares, agregar peso personalizado, eliminar disco).
  - Vista previa de recalibración delegando en `recalibrateProfileFromCycle` de `src/domain/rules.ts`.
- Componente `src/ui/EquipmentPanel.tsx`:
  - Editor móvil de **Mi Equipo** (peso de barra, lista de discos con steppers táctiles >= 44px, alta de disco personalizado, toggles de mancuernas/bandas/banco/rack/barra de dominadas y botón guardar).
  - Asistente guiado **Recalibrar desde ciclo previo** (selector de levantamiento, peso usado, reps logradas, relación TM `85%` o `90%`, vista previa de 1RM Epley + TM sugerido y botón para aplicar al perfil).
- Desglose compacto de discos por serie en `src/ui/SetChecklist.tsx` (prop opcional `equipment?: EquipmentInventory | null`).
- Integración en `src/ui/SessionScreen.tsx` (pestaña `Equipo` y propagación de `equipment` a `SetChecklist`) y estilos en `src/App.css`.

### Fuera de alcance (NO implementar aquí)
- Temporizador de sesión/descanso (`T7`).
- Historial y gráficos SVG (`T8`).
- Coach 5/3/1 y metas de ciclo (`T9`).
- Tema Darth Vader (`T10`).

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** `calculatePlateLoadout`, `recalibrateProfileFromCycle`, `LIFT_NAMES`, `EquipmentInventory`, `LiftProfile`, `PlatePair`.
- **Persistencia (`src/storage/`):** `getEquipment`, `saveEquipment`, `saveProfile`.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T6-equipment-plates-recalibration.md`
  - `src/ui/equipment-view.ts`
  - `src/ui/equipment-view.test.ts`
  - `src/ui/EquipmentPanel.tsx`
- Modificar:
  - `src/ui/SetChecklist.tsx`
  - `src/ui/SessionScreen.tsx`
  - `src/App.css`

## 5. Criterios de aceptación
1. El usuario puede editar barra, pares de discos y accesorios, y los cambios persisten en IndexedDB.
2. Cada serie en `SetChecklist` muestra los discos por lado (o aviso claro si el peso es aproximado o menor a la barra).
3. El asistente de recalibración calcula 1RM y TM usando `src/domain/rules.ts` y actualiza el perfil del levantamiento elegido.
4. Botones y controles móviles cumplen ergonomía táctil (`>= 44px`).
5. `npm run gate` pasa en verde (`exit code 0`).
