@echo off
title The Last Ferry
cd /d "%~dp0"

echo ==================================================
echo   The Last Ferry
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 goto no_node

if exist "node_modules" goto start_server
echo Installing dependencies...
call npm.cmd install
if errorlevel 1 goto install_fail

:start_server
echo Starting dev server at http://localhost:4200 ...
echo Press Ctrl+C to stop.
echo.
call npx.cmd ng serve --port 4200 --open
if errorlevel 1 goto serve_fail
goto end

:no_node
echo [ERROR] Node.js not found. Please install Node.js first.
pause
exit /b 1

:install_fail
echo [ERROR] npm install failed.
pause
exit /b 1

:serve_fail
echo.
echo [ERROR] Failed to start server. Port 4200 may already be in use.
pause
exit /b 1

:end