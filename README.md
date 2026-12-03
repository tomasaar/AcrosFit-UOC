# Acros Fit Web

Aplicación frontend de Acros Fit desarrollada con Angular 21 y TypeScript.

## Aplicación desplegada

Producción: https://acros-fit-web.vercel.app

## Requisitos

- Node.js 20 o superior
- npm

## Instalación

```bash
npm install
```

## Desarrollo local

```bash
npm start
```

Accede a `http://localhost:4200`.

## Build de producción

```bash
npm run build
```

La salida se genera en `dist/acros-fit-web/browser`.

## Pruebas

```bash
npm test
```

## Rutas principales

- `/`: página pública.
- `/auth`, `/auth/login`, `/auth/register`: autenticación.
- `/onboarding`: incorporación guiada.
- `/dashboard`: panel principal.
- `/profile`: perfil y privacidad.

Las rutas protegidas utilizan `authGuard`. En esta versión, la autenticación y los datos muestran la experiencia de demostración en el cliente y requieren una API propia para convertirse en persistencia y autorización reales.

La API NestJS y las instrucciones para conectarla con PostgreSQL en Supabase están en [backend/](./backend/README.md).

Los wireframes académicos de baja fidelidad están separados de la aplicación oficial en [prototipos-lowfi/](./prototipos-lowfi/). Abre `prototipos-lowfi/index.html` para recorrerlos e imprimir cada pantalla.
