@echo off
setlocal
set "ROOT=%~dp0"
set "SRC=%ROOT%release\WNFH-Hub-portable.exe"
if not exist "%SRC%" (
  echo Portable build not found: "%SRC%"
  echo Run "pnpm install" and "pnpm dist" in this folder first.
  pause
  exit /b 1
)
for %%I in ("%ROOT%..\..") do set "WORKSPACE=%%~fI"
set "CACHE=%LOCALAPPDATA%\WnFH-Hub\app"
if not exist "%CACHE%" mkdir "%CACHE%"
copy /Y "%SRC%" "%CACHE%\ShtabModa.exe" >nul
if errorlevel 1 (
  echo Could not copy the app to "%CACHE%".
  echo Run this file from a normal Windows Explorer window, not from DSH.
  pause
  exit /b 1
)
start "" "%CACHE%\ShtabModa.exe" "--workspace=%WORKSPACE%" %*
endlocal
