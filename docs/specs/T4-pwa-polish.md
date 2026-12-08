# Spec — T4: PWA Offline y Pulido (`vite.config.ts` / `public`)

## 1. Objetivo
Convertir la app 5/3/1 en una PWA instalable en el celular con soporte 100% offline (manifiesto web, iconos 192/512/SVG, service worker Workbox, metadatos móviles iOS/Android e indicador de modo sin conexión) y cerrar la verificación completa del proyecto.

## 2. Alcance
### Incluido
- Configurar `VitePWA` en `vite.config.ts` con:
  - `registerType: 'autoUpdate'` e `injectRegister: 'auto'`.
  - Manifiesto completo en español (`name`, `short_name`, `description`, `theme_color`, `background_color`, `display: 'standalone'`, `orientation: 'portrait'`, `lang: 'es'`, iconos `192x192`, `512x512`, `maskable` y SVG).
  - Precaching Workbox (`globPatterns` cubriendo `js, css, html, png, svg, webmanifest`, `cleanupOutdatedCaches: true`) para funcionamiento offline en el gimnasio.
- Generar iconos PWA propios de la app 5/3/1 en `public/`:
  - `public/pwa-icon.svg`
  - `public/pwa-192x192.png`
  - `public/pwa-512x512.png`
- Pulir `index.html` en español (`lang="es"`, `viewport-fit=cover`, `theme-color`, `apple-touch-icon`, `mobile-web-app-capable`, título y descripción).
- Añadir indicador discreto de estado sin conexión (`navigator.onLine` + eventos `online`/`offline`) en `src/ui/SessionScreen.tsx` informando que los datos se siguen guardando localmente.
- Validar que `npm run build` genera `dist/manifest.webmanifest` y `dist/sw.js`, y que `scripts/factory-gate.ps1 -Full -Task T4` pasa 100% en verde.

### Fuera de alcance (NO implementar aquí)
- Notificaciones push remotas o sincronización en la nube (la app es estrictamente local-first).
- Cambios de reglas de negocio en `src/domain/` o esquema de IndexedDB en `src/storage/`.

## 3. Contratos y dependencias
- **Build / PWA:** `vite-plugin-pwa` (ya instalado en `package.json`).
- **UI (`src/ui/SessionScreen.tsx`):** estado de red local (`navigator.onLine`) sin dependencias externas.

## 4. Archivos permitidos
- Crear:
  - `docs/specs/T4-pwa-polish.md`
  - `public/pwa-icon.svg`
  - `public/pwa-192x192.png`
  - `public/pwa-512x512.png`
- Modificar:
  - `vite.config.ts`
  - `index.html`
  - `src/ui/SessionScreen.tsx`
  - `src/App.css`
  - `docs/factory-plan.md` (marcar T4 `[x]` solo al pasar Gate y Review)

## 5. Criterios de aceptación
1. `vite.config.ts` configura `VitePWA` con manifiesto instalable y Workbox offline sin romper `tsc --noEmit` ni `oxlint`.
2. Existen iconos reales y válidos en `public/` (`pwa-icon.svg`, `pwa-192x192.png`, `pwa-512x512.png`) referenciados en el manifiesto y en `index.html`.
3. `index.html` incluye `lang="es"`, `theme-color`, `viewport-fit=cover`, `apple-touch-icon` y metadatos PWA móviles.
4. En modo sin conexión se muestra un aviso claro de que la app opera localmente sin perder datos.
5. `scripts/factory-gate.ps1 -Full -Task T4` pasa en verde (`exit code 0`) y `dist/` contiene `manifest.webmanifest` y `sw.js`.
