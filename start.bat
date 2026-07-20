@echo off
chcp 65001 >nul
cd /d "%~dp0"

if "%VIBEHUB_PORT%"=="" (set VH_PORT=5720) else (set VH_PORT=%VIBEHUB_PORT%)

rem Kill any existing server holding the port
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /c:":%VH_PORT% " ^| findstr "LISTENING"') do (
    echo [VibeHub] Killing existing server on port %VH_PORT% - PID %%p
    taskkill /f /t /pid %%p >nul 2>&1
)

if not exist node_modules (
    echo [VibeHub] Installing dependencies...
    call npm install
    if errorlevel 1 goto :fail
)

if not exist client\dist\index.html (
    echo [VibeHub] Building client...
    call npm run build
    if errorlevel 1 goto :fail
)

echo [VibeHub] Starting: http://127.0.0.1:%VH_PORT%
echo [VibeHub] Press Ctrl+C in this window to stop. (Managed dev servers are cleaned up too)
start "" cmd /c "timeout /t 2 >nul & start "" http://127.0.0.1:%VH_PORT%"
call npm start

echo.
echo [VibeHub] Server stopped.
pause
exit /b 0

:fail
echo.
echo [VibeHub] Failed. Check the error messages above.
pause
exit /b 1
