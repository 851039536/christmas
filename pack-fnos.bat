@echo off
setlocal EnableExtensions
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto :missing_tools

echo Building web/server bundles and packing the default fnOS FPK...
node scripts\pack-fnos.mjs %*
if errorlevel 1 goto :failed

echo.
echo Done. Upload the FPK shown above to fnOS App Center - Manual Install.
echo (AOT variant: run "node scripts\pack-aot.mjs" on x86_64 Linux / container.)
if /i not "%PACK_NO_PAUSE%"=="1" pause
exit /b 0

:missing_tools
echo.
echo ERROR: Node.js 22+ is required.
echo Install Node.js LTS, reopen this window, then run this file again.
if /i not "%PACK_NO_PAUSE%"=="1" pause
exit /b 1

:failed
echo.
echo Packaging failed. See the error above.
if /i not "%PACK_NO_PAUSE%"=="1" pause
exit /b 1
