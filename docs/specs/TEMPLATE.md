# Spec — T<N>: <Título corto de la tarea>

## 1. Objetivo
Descripción en 2–3 líneas de qué resuelve esta tarea para el usuario.

## 2. Alcance
### Incluido
- Punto concreto 1
- Punto concreto 2

### Fuera de alcance (NO implementar aquí)
- Qué corresponde a tareas futuras (`T<N+1>`, etc.)

## 3. Contratos y dependencias
- **Dominio (`src/domain/`):** tipos y funciones puras que se consumen (sin duplicar fórmulas).
- **Persistencia (`src/storage/`):** funciones del repositorio/semilla que se consumen.

## 4. Archivos permitidos
- Crear:
  - `ruta/archivo-nuevo.ts`
- Modificar:
  - `ruta/archivo-existente.ts`

## 5. Criterios de aceptación
1. Criterio funcional verificable 1.
2. Criterio funcional verificable 2.
3. Pruebas automatizadas en Vitest cubriendo los flujos principales y bordes.
4. `npm run gate` pasa en verde (`exit code 0`).
