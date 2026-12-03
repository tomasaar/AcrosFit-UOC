# Acros Fit API

API REST propia desarrollada con NestJS. La autenticación, las contraseñas, los JWT, los roles, las validaciones y las reglas de negocio se implementan aquí. Supabase se usa exclusivamente como proveedor de PostgreSQL gestionado; no se usa Supabase Auth ni su API de datos.

## Requisitos

- Node.js 20+
- npm
- Proyecto Supabase con PostgreSQL

## Preparar el entorno local

1. Copia `.env.example` como `.env`.
2. En Supabase abre **Project Settings → Database → Connection string**.
3. Configura `DATABASE_URL` y `DIRECT_URL` con las cadenas PostgreSQL adecuadas al modo de conexión disponible en tu proyecto. Mantén `sslmode=require`.
4. Genera un valor aleatorio privado de al menos 32 caracteres para `JWT_ACCESS_SECRET`.
5. No compartas ni subas `.env`; está excluido de Git.

No pegues la contraseña de Supabase en el chat. La contraseña puede contener caracteres que requieren codificación URL; conserva exactamente la cadena de conexión entregada por Supabase.

## Instalar, crear tablas e iniciar

```bash
npm install
npm run prisma:generate
npm run prisma:migrate:dev -- --name init
npm run start:dev
```

La API escucha en `http://localhost:3001`. CORS permite por defecto `http://localhost:4201`; `FRONTEND_ORIGIN` acepta una lista separada por comas.

## Endpoints iniciales

- `GET /api/health`: comprueba API y conexión PostgreSQL.
- `POST /api/auth/register`: crea una cuenta de persona asesorada y su perfil.
- `POST /api/auth/login`: valida credenciales y devuelve `{ "access_token": "..." }`.
- `GET /api/auth/me`: devuelve el usuario de la sesión; requiere `Authorization: Bearer <token>`.

El registro público solo crea cuentas `client`. Entrenadores, nutricionistas y administradores requieren un flujo controlado de alta/asignación para evitar que un usuario se otorgue privilegios. El guard `RolesGuard` y el decorador `@Roles()` están disponibles para proteger módulos posteriores.

## Modelo de datos inicial

El esquema Prisma crea `users`, `client_profiles`, `professional_profiles`, `accompaniments`, `plans`, `check_ins` y `plan_changes`, junto con enums e índices. Las contraseñas se almacenan con bcrypt; los endpoints nunca devuelven el hash.

## Pruebas y producción

```bash
npm test
npm run build
npm run prisma:migrate:deploy
npm run start:prod
```

Para producción configura las mismas variables en el proveedor de hosting de NestJS y ejecuta `prisma:migrate:deploy` durante el proceso de despliegue. Nunca uses la cadena con privilegios administrativos en el navegador; el frontend solo consumirá esta API.
