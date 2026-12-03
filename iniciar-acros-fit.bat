@echo off
setlocal

set "PROJECT_DIR=%~dp0"

if not exist "%PROJECT_DIR%backend\.env" (
  echo Aviso: no se encuentra backend\.env. La API necesita DATABASE_URL, DIRECT_URL y JWT_ACCESS_SECRET.
  echo Configura backend\.env antes de usar la autenticacion contra la base de datos.
)

if not exist "%PROJECT_DIR%node_modules" (
  echo Error: faltan las dependencias del frontend. Ejecuta npm install en la carpeta del proyecto.
  pause
  exit /b 1
)

if not exist "%PROJECT_DIR%backend\node_modules" (
  echo Error: faltan las dependencias del backend. Ejecuta npm install en la carpeta backend.
  pause
  exit /b 1
)

start "Acros Fit API - NestJS" /D "%PROJECT_DIR%backend" cmd /k "set PORT=3001&& npm run start:dev"
timeout /t 2 /nobreak >nul
start "Acros Fit Web - Angular" /D "%PROJECT_DIR%" cmd /k "npm start -- --port 4201"

echo.
echo Backend:  http://localhost:3001/api
echo Frontend: http://localhost:4201
echo Deja abiertas las dos ventanas de terminal.

endlocal
