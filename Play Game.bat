@echo off
title MAHABHARATA: THE CHAKRAVYUH
set "GAME=%~dp0index.html"
rem Opens the game as a standalone app window (Edge or Chrome); falls back to the default browser.
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="file:///%GAME:\=/%" --start-fullscreen
  exit /b
)
if exist "%CHROME%" (
  start "" "%CHROME%" --app="file:///%GAME:\=/%" --start-fullscreen
  exit /b
)
start "" "%GAME%"
