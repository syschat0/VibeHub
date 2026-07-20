@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist node_modules (
    echo [VibeHub] Installing dependencies...
    call npm install
    if errorlevel 1 goto :fail
)

echo [VibeHub] Building client + typechecking server...
call npm run build
if errorlevel 1 goto :fail

echo.
echo [VibeHub] Build complete. Restart start.bat (or refresh the browser with Ctrl+F5) to apply.
pause
exit /b 0

:fail
echo.
echo [VibeHub] Build failed. Check the error messages above.
pause
exit /b 1
