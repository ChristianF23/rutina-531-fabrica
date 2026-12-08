# Factory Reference — Contexto de Referencia

## Base del Proyecto
- Repositorio de referencia: zazencodes-season-3 (patrones de fábrica de software con agentes, tableros/herramientas de desarrollo, eficiencia de contexto/tokens y diseño de skills/reglas).
- Dominio fitness: método 5/3/1 Local-First adaptado al registro de sesiones (*Deadlift*, *Press banca*, *Sentadilla*, *Press militar*), calentamiento, series principales, FSL, repeticiones en última serie, asistencia (con carga, peso corporal o isométricos), vuelta a la calma, notas y gamificación ligera.

## Reglas Operativas para los Agentes
- Leer únicamente los archivos necesarios para la tarea activa antes de proponer cambios.
- Proponer un plan breve de archivos antes de editar múltiples archivos.
- Mantener la lógica pura de dominio en src/domain/ separada de la persistencia (src/storage/) y la UI (src/ui/).
- Validar cada entrega en Windows con 
px tsc --noEmit y 
px vitest run.
