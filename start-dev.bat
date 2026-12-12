@echo off
REM Starts the Loyalty360 backend and frontend, each in its own window.
REM Put this file in the project root (next to the backend and frontend folders).

cd /d "%~dp0"

REM Install dependencies the first time (skipped if node_modules already exists)
if not exist "backend\node_modules" (
    echo Installing backend dependencies...
    pushd backend && call npm install && popd
)
if not exist "frontend\node_modules" (
    echo Installing frontend dependencies...
    pushd frontend && call npm install && popd
)

start "Loyalty360 Backend" cmd /k "cd /d "%~dp0backend" && npm run dev"
start "Loyalty360 Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo Backend and frontend are starting in separate windows.
echo Close those windows (or press Ctrl+C in them) to stop the servers.
