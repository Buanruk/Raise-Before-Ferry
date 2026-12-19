@echo off
title Push Raise Before Ferry to GitHub
cd /d "%~dp0"

echo ==================================================
echo   Push Raise Before Ferry to GitHub
echo ==================================================
echo.
echo Pushing branch main to https://github.com/Buanruk/Raise-Before-Ferry.git ...
echo If a GitHub sign-in window appears, please sign in to authorize.
echo.

"C:\Program Files\Git\cmd\git.exe" push -u origin main
if errorlevel 1 goto fail

echo.
echo ==================================================
echo   PUSH SUCCESS!
echo   Next: Open https://github.com/Buanruk/Raise-Before-Ferry/settings/pages
echo   and set Source = GitHub Actions
echo   Live URL: https://buanruk.github.io/Raise-Before-Ferry/
echo ==================================================
pause
exit /b 0

:fail
echo.
echo [ERROR] Push failed. Please check the error message above.
pause
exit /b 1