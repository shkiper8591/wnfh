@echo off
setlocal EnableExtensions
set "ROOT=%~dp0"
set "APP_DIR=%ROOT%release\app"
set "PORTABLE=%ROOT%release\GenShtab-portable.exe"
for %%I in ("%ROOT%..\..") do set "WORKSPACE=%%~fI"

if not exist "%APP_DIR%\GenShtab.exe" goto :portable
if not exist "%APP_DIR%\runtime-version.txt" goto :portable
set "RUNTIME_ID="
for /f "usebackq delims=" %%V in ("%APP_DIR%\runtime-version.txt") do if not defined RUNTIME_ID set "RUNTIME_ID=%%V"
if not defined RUNTIME_ID goto :portable

set "RUNTIME_ROOT=%LOCALAPPDATA%\GenShtab\runtime"
set "RUNTIME_DIR=%RUNTIME_ROOT%\%RUNTIME_ID%"
if exist "%RUNTIME_DIR%\GenShtab.exe" if exist "%RUNTIME_DIR%\.ready" goto :runfast

if not exist "%RUNTIME_ROOT%" mkdir "%RUNTIME_ROOT%"
robocopy "%APP_DIR%" "%RUNTIME_DIR%" /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo Could not prepare the fast runtime cache.
  goto :portable
)
> "%RUNTIME_DIR%\.ready" echo ok
for /d %%D in ("%RUNTIME_ROOT%\*") do if /I not "%%~nxD"=="%RUNTIME_ID%" rmdir /s /q "%%D" >nul 2>nul

:runfast
start "" "%RUNTIME_DIR%\GenShtab.exe" "--workspace=%WORKSPACE%" %*
exit /b 0

:portable
if not exist "%PORTABLE%" (
  echo Portable build not found: "%PORTABLE%"
  echo Run "pnpm install" and "pnpm dist" in this folder first.
  pause
  exit /b 1
)
set "CACHE=%LOCALAPPDATA%\GenShtab\app"
if not exist "%CACHE%" mkdir "%CACHE%"
xcopy /D /Y "%PORTABLE%" "%CACHE%\GenShtab.exe" >nul
if errorlevel 1 (
  echo Could not copy the app to "%CACHE%".
  echo Run this file from a normal Windows Explorer window, not from DSH.
  pause
  exit /b 1
)
start "" "%CACHE%\GenShtab.exe" "--workspace=%WORKSPACE%" %*
endlocal
