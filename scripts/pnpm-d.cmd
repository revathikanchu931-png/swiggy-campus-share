@echo off
setlocal
for %%I in ("%~dp0..") do set "PROJECT_ROOT=%%~fI"
cd /d "%PROJECT_ROOT%"
if /I not "%PROJECT_ROOT:~0,2%"=="D:" (
  echo This launcher only runs projects from D:.
  exit /b 2
)
set "NODE_HOME=%PROJECT_ROOT%\.tools\node-v22.24.0\node-v22.24.0-win-x64"
set "PNPM_BIN=%PROJECT_ROOT%\.tools\pnpm\node_modules\.bin"
set "PNPM_ENTRY=%PROJECT_ROOT%\.tools\pnpm\node_modules\pnpm\bin\pnpm.cjs"
if not exist "%NODE_HOME%\node.exe" (
  echo Run .\scripts\bootstrap-d.ps1 first.
  exit /b 2
)
if not exist "%PNPM_ENTRY%" (
  echo Run .\scripts\bootstrap-d.ps1 first.
  exit /b 2
)
if not exist "%PROJECT_ROOT%\.tmp" mkdir "%PROJECT_ROOT%\.tmp"
if not exist "%PROJECT_ROOT%\.npm-cache" mkdir "%PROJECT_ROOT%\.npm-cache"
set "TEMP=%PROJECT_ROOT%\.tmp"
set "TMP=%PROJECT_ROOT%\.tmp"
set "NODE_COMPILE_CACHE=%PROJECT_ROOT%\.tmp\node-compile-cache"
set "npm_config_cache=%PROJECT_ROOT%\.npm-cache"
set "PNPM_HOME=%PROJECT_ROOT%\.pnpm-home"
set "PNPM_STORE_DIR=%PROJECT_ROOT%\.pnpm-store"
set "npm_config_store_dir=%PROJECT_ROOT%\.pnpm-store"
for /d %%P in ("%PROJECT_ROOT%\node_modules\.pnpm\@prisma+client@*") do if exist "%%P\node_modules\.prisma\client\query_engine-windows.dll.node" set "PRISMA_QUERY_ENGINE_LIBRARY=%%P\node_modules\.prisma\client\query_engine-windows.dll.node"
set "PLAYWRIGHT_BROWSERS_PATH=%PROJECT_ROOT%\.playwright-browsers"
set "PATH=%NODE_HOME%;%PNPM_BIN%;%PROJECT_ROOT%\node_modules\.bin;%SystemRoot%\System32;%SystemRoot%;%SystemRoot%\System32\Wbem;%SystemRoot%\System32\WindowsPowerShell\v1.0"
"%NODE_HOME%\node.exe" "%PNPM_ENTRY%" %*
exit /b %ERRORLEVEL%





