@echo off
rem Opens the game in the default browser, on this PC only, from the dev server (the web build has no tuning menu or debug options).
rem Double-click to run; close this window to stop it. For the phone over Tailscale, use start-playtest.bat instead.
title Blessed Company browser playtest
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm was not found. Install Node 20 or newer, then try again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo First run: installing packages...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)

rem Already running from an earlier double-click: the dev server reloads on every change, so just open the page.
netstat -ano | findstr /r /c:":5173 .*LISTENING" >nul
if not errorlevel 1 (
  start "" "http://localhost:5173/"
  exit /b 0
)

echo.
echo Game link: http://localhost:5173/  (pause the game and pick Tuning for the tuning menu)
echo Close this window to stop the game server.
echo.
call npm run dev -- --port 5173 --strictPort --open
echo.
echo The server stopped. If it said port 5173 is in use, a server is already running.
pause
