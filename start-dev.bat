@echo off
title MediLoop AI — Development Services
setlocal

echo ==========================================
echo  MediLoop AI — Start Development Services
echo ==========================================
echo.

:: Verify .env exists
if not exist "%~dp0.env" (
    echo [ERROR] .env file not found at %~dp0.env
    echo         Copy .env.example to .env and fill in your API keys.
    pause
    exit /b 1
)

:: Determine Python: prefer the virtual environment
set PYTHON_BIN=python
if exist "%~dp0ai-service\.venv\Scripts\python.exe" (
    set PYTHON_BIN=%~dp0ai-service\.venv\Scripts\python.exe
    echo [OK] Using virtual environment: ai-service\.venv
) else (
    echo [WARN] No .venv found — using system Python. Run:
    echo        cd ai-service ^&^& python -m venv .venv ^&^& .venv\Scripts\activate ^&^& pip install -r requirements.txt
)

:: Check if FastAPI is already responding
powershell -Command "try { $null = Invoke-WebRequest -Uri 'http://127.0.0.1:8002/health' -UseBasicParsing -TimeoutSec 2; exit 0 } catch { exit 1 }" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] FastAPI OCR service already running on port 8002
) else (
    echo [STARTING] FastAPI OCR service on port 8002...
    start "MediLoop OCR Service" /MIN cmd /c ""%PYTHON_BIN%" -m uvicorn main:app --host 127.0.0.1 --port 8002 2>&1 | tee %%TEMP%%\mediloop-ocr.log"
    :: Give it 4 seconds to start
    timeout /t 4 /nobreak >nul
    powershell -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8002/health' -UseBasicParsing -TimeoutSec 3; Write-Host '[OK] FastAPI is up:' $r.Content } catch { Write-Host '[WARN] FastAPI may still be starting. Check the OCR window.' }"
)

echo.

:: Check if Java Spring Boot is already responding
powershell -Command "try { $null = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/api/health' -UseBasicParsing -TimeoutSec 2; exit 0 } catch { exit 1 }" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] Java Spring Boot backend already running on port 8080
) else (
    echo [STARTING] Java Spring Boot backend on port 8080...
    start "MediLoop Java Backend" /MIN cmd /c "cd /d "%~dp0backend" && mvn spring-boot:run"
    :: Give it 6 seconds to initialize
    timeout /t 6 /nobreak >nul
    powershell -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/api/health' -UseBasicParsing -TimeoutSec 5; Write-Host '[OK] Java Backend is up:' $r.Content } catch { Write-Host '[INFO] Java Backend is starting up in background.' }"
)

echo.

:: Start Vite dev server
echo [STARTING] Vite dev server...
start "MediLoop Vite" cmd /c "cd /d "%~dp0frontend" && npm run dev"

echo.
echo ==========================================
echo  Services starting:
echo  FastAPI OCR   : http://127.0.0.1:8002
echo  Java Backend  : http://127.0.0.1:8080
echo  Health check  : http://127.0.0.1:8080/api/health
echo  Frontend      : http://localhost:5173 (or 5174 if 5173 is taken)
echo.
echo  To STOP: close the extra terminal windows, or
echo           run: taskkill /F /IM python.exe /IM node.exe /IM java.exe
echo ==========================================
echo.
pause
