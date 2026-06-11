@echo off
setlocal enabledelayedexpansion
title Arena Print Service - Setup automatico
color 0E

:: ============================================================
:: Arena Restobar - Setup automatico del Print Service
:: Genera log completo en logs\setup-arena.log para diagnostico.
:: NUNCA se cierra solo: siempre pausa al final (success o error).
:: ============================================================

:: ----- Auto-elevar a admin si hace falta -----
net session >nul 2>&1
if errorlevel 1 (
    echo [Info] Este setup requiere permisos de administrador.
    echo [Info] Solicitando elevacion...
    powershell -Command "Start-Process -Verb RunAs -FilePath '%~f0'"
    exit /b 0
)

cd /d "%~dp0.."
set "PROJECT_DIR=%CD%"
set "START_BAT=%PROJECT_DIR%\scripts\start.bat"
set "LOG_DIR=%PROJECT_DIR%\logs"
set "LOG=%LOG_DIR%\setup-arena.log"

if not exist "%LOG_DIR%" mkdir "%LOG_DIR%" >nul 2>&1

:: Header del log (limpia el archivo y escribe encabezado)
> "%LOG%" echo === Arena Print Service Setup ===
>>"%LOG%" echo Fecha: %DATE% %TIME%
>>"%LOG%" echo Usuario: %USERNAME%  PC: %COMPUTERNAME%
>>"%LOG%" echo PROJECT_DIR: %PROJECT_DIR%
>>"%LOG%" echo.

cls
echo.
echo ============================================================
echo   Arena Restobar - Setup automatico del Print Service
echo ============================================================
echo   Log completo: %LOG%
echo ============================================================
echo.

if not exist "%START_BAT%" (
    call :log "[ERROR] No se encontro %START_BAT%"
    call :log "        Asegurate de que la carpeta print-service\ este completa."
    set "EXIT_REASON=falta start.bat"
    goto end
)

:: ----- 1) Verificar Node.js -----
call :log "[1/7] Verificando Node.js..."
where node >nul 2>&1
if errorlevel 1 (
    call :log "       Node.js NO esta instalado. Intentando instalar via winget..."
    winget --version >nul 2>&1
    if errorlevel 1 (
        call :log "[ERROR] winget no disponible y Node.js falta."
        call :log "        Instala Node.js LTS manualmente desde:"
        call :log "        https://nodejs.org/en/download"
        start "" "https://nodejs.org/en/download"
        set "EXIT_REASON=Node.js no instalado y winget no disponible"
        goto end
    )
    >>"%LOG%" echo --- winget install Node.js LTS ---
    winget install -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements >>"%LOG%" 2>&1
    if errorlevel 1 (
        call :log "[ERROR] Fallo la instalacion de Node.js via winget. Ver log."
        start "" "https://nodejs.org/en/download"
        set "EXIT_REASON=winget install Node.js fallo"
        goto end
    )
    call :refresh_path
    where node >nul 2>&1
    if errorlevel 1 (
        call :log "[ERROR] Node.js instalado pero no esta en PATH."
        call :log "        Cierra esta ventana, vuelve a abrir setup-arena.bat y deberia funcionar."
        set "EXIT_REASON=Node.js instalado pero PATH sin actualizar"
        goto end
    )
)
for /f "delims=" %%v in ('node -v') do set NODE_VER=%%v
call :log "       Node.js detectado: %NODE_VER%"
call :log ""

:: ----- 2) Modo de estacion -----
call :log "[2/7] Modo de estacion (que imprime esta PC):"
echo.
echo         1. Cocina + Barra (todo)            ^<-- principal
echo         2. Solo Cocina
echo         3. Solo Barra
echo         4. Barra 1 (arriba)
echo         5. Barra 2 (abajo)
echo         6. Cocina + Barra 1
echo.
set "STATION_OPT=1"
set /p STATION_OPT="        Opcion [1]: "

set "STATION_MODE=both"
if "%STATION_OPT%"=="2" set "STATION_MODE=kitchen"
if "%STATION_OPT%"=="3" set "STATION_MODE=bar"
if "%STATION_OPT%"=="4" set "STATION_MODE=bar-1"
if "%STATION_OPT%"=="5" set "STATION_MODE=bar-2"
if "%STATION_OPT%"=="6" set "STATION_MODE=kitchen+1"

call :log "       Opcion ingresada: '%STATION_OPT%'  ->  Modo: %STATION_MODE%"
call :log ""

:: ----- 3) Crear/actualizar .env -----
call :log "[3/7] Configurando .env..."
if not exist ".env.example" (
    call :log "[ERROR] Falta .env.example en %PROJECT_DIR%"
    set "EXIT_REASON=falta .env.example"
    goto end
)

(
    echo # Generado por setup-arena.bat
    echo API_URL=https://arena-api.odincodex.com
    echo PORT=6441
    echo STATION_MODE=%STATION_MODE%
    echo RECEIPT_PRINTER=auto
    echo KITCHEN_PRINTER=auto
    echo BAR_PRINTER=auto
) > ".env"

call :log "       .env creado con STATION_MODE=%STATION_MODE%"
call :log ""

:: ----- 4) Detectar/instalar impresora POS-58 -----
call :log "[4/7] Verificando impresora POS-58 en Windows..."
>>"%LOG%" echo --- inicio bloque impresora ---
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Continue';" ^
  "try {" ^
  "  $existing = Get-Printer -ErrorAction SilentlyContinue ^| Where-Object { $_.Name -match 'POS-58^|POS-COCINA^|POS-BARRA^|POS-FACTURA^|Roccia^|RC-58' } ^| Select-Object -First 1;" ^
  "  if ($existing) { Write-Host ('OK_EXISTING: ' + $existing.Name + ' en ' + $existing.PortName); exit 0 }" ^
  "  Write-Host 'INFO: no existe POS-58, intentando crear...';" ^
  "  if (-not (Get-PrinterDriver -Name 'Generic / Text Only' -ErrorAction SilentlyContinue)) {" ^
  "    try { Add-PrinterDriver -Name 'Generic / Text Only' -ErrorAction Stop; Write-Host 'OK: driver Generic / Text Only agregado' }" ^
  "    catch { Write-Host ('WARN: no se pudo agregar driver Generic / Text Only: ' + $_.Exception.Message) }" ^
  "  }" ^
  "  $usedPorts = (Get-Printer -ErrorAction SilentlyContinue ^| Select-Object -ExpandProperty PortName);" ^
  "  $freePort = $null;" ^
  "  foreach ($n in 1..9) { $p = ('USB00' + $n); if ($usedPorts -notcontains $p) { try { Get-PrinterPort -Name $p -ErrorAction Stop ^| Out-Null; $freePort = $p; break } catch {} } }" ^
  "  if (-not $freePort) { foreach ($n in 1..9) { $p = ('USB00' + $n); if ($usedPorts -notcontains $p) { Add-PrinterPort -Name $p -ErrorAction SilentlyContinue; $freePort = $p; break } } }" ^
  "  if (-not $freePort) { Write-Host 'ERROR: no se encontro puerto USB libre. Conecta la POS-58 por USB.'; exit 0 }" ^
  "  Write-Host ('INFO: usando puerto ' + $freePort);" ^
  "  Add-Printer -Name 'POS-58' -DriverName 'Generic / Text Only' -PortName $freePort -ErrorAction Stop;" ^
  "  Write-Host ('OK_CREATED: POS-58 en ' + $freePort);" ^
  "} catch { Write-Host ('ERROR: ' + $_.Exception.Message) }" >> "%LOG%" 2>&1

:: Mostrar resultado del bloque powershell en consola
for /f "usebackq tokens=*" %%L in (`powershell -NoProfile -Command "Get-Content '%LOG%' -Tail 20 ^| Where-Object { $_ -match '^(OK_|INFO|WARN|ERROR)' }"`) do (
    echo        %%L
)
call :log ""

:: ----- 5) Instalar dependencias -----
call :log "[5/7] Instalando dependencias (puede tardar 1-2 min la primera vez)..."
if not exist "node_modules" (
    >>"%LOG%" echo --- npm install ---
    call npm install --silent >>"%LOG%" 2>&1
    if errorlevel 1 (
        call :log "[ERROR] npm install fallo. Ver log para detalles."
        set "EXIT_REASON=npm install fallo"
        goto end
    )
    call :log "       Dependencias instaladas."
) else (
    call :log "       node_modules ya existe, saltando."
)
call :log ""

:: ----- 6) Tarea programada de auto-arranque -----
call :log "[6/7] Creando tarea programada ArenaPrintService..."
schtasks /Query /TN "ArenaPrintService" >nul 2>&1
if not errorlevel 1 (
    call :log "       Tarea ya existe, recreando..."
    schtasks /Delete /TN "ArenaPrintService" /F >>"%LOG%" 2>&1
)

schtasks /Create /F /TN "ArenaPrintService" /SC ONLOGON /RL HIGHEST ^
  /TR "\"%START_BAT%\" --%STATION_MODE%" /IT >>"%LOG%" 2>&1

if errorlevel 1 (
    call :log "[WARN] No se pudo crear la tarea programada (no critico). Ver log."
) else (
    call :log "       Tarea creada. Auto-arranca al iniciar sesion Windows."
)
call :log ""

:: ----- 7) Arrancar servicio AHORA en ventana aparte -----
call :log "[7/7] Lanzando el servicio en ventana aparte..."
start "Arena Print Service" cmd /k "\"%START_BAT%\" --%STATION_MODE%"

timeout /t 3 /nobreak >nul
start "" "http://localhost:6441/status"

call :log ""
call :log "=== Setup completado OK ==="
set "EXIT_REASON=ok"

:end
echo.
echo ============================================================
if /i "%EXIT_REASON%"=="ok" (
    echo   LISTO  -  Setup completado correctamente
) else (
    echo   ATENCION  -  Termino con: %EXIT_REASON%
    echo   Revisa el log:  %LOG%
)
echo ============================================================
echo.
echo   Log completo: %LOG%
echo.
echo   El servicio quedo corriendo en una ventana separada (si llego al paso 7).
echo   Auto-arranca en cada inicio de sesion Windows.
echo.
echo   Verificar:    http://localhost:6441/status
echo   Reiniciar:    scripts\start.bat  (en otra ventana)
echo   Quitar auto:  schtasks /Delete /TN "ArenaPrintService" /F
echo.
echo ============================================================
echo   Esta ventana NO se cierra sola. Presiona una tecla para salir.
echo ============================================================
pause >nul
exit /b 0

:: ====== Funciones helpers ======

:log
:: Escribe el mensaje a consola Y al log con timestamp
echo %~1
>>"%LOG%" echo [%TIME%] %~1
exit /b 0

:refresh_path
for /f "tokens=2*" %%A in ('reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v Path 2^>nul') do set "SYS_PATH=%%B"
for /f "tokens=2*" %%A in ('reg query "HKCU\Environment" /v Path 2^>nul') do set "USR_PATH=%%B"
set "PATH=%SYS_PATH%;%USR_PATH%"
exit /b 0
