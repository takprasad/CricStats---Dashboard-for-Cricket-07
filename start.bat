@echo off
setlocal EnableDelayedExpansion

:: ══════════════════════════════════════════════════════════════
::  CricStats — start.bat
::  Starts llama-server (Gemma 4:2b) + Flask app together
::
::  EXPECTED FOLDER STRUCTURE:
::
::  CricStats\
::  ├── start.bat            ← this file  (double-click to run)
::  ├── app.py
::  ├── requirements.txt
::  ├── static\
::  │   ├── index.html
::  │   ├── style.css
::  │   └── app.js
::  ├── models\
::  │   ├── gemma-3-4b-it-Q4_K_M.gguf
::  │   └── mmproj-gemma-3-4b-it-f16.gguf
::  └── llama-server\
::      └── llama-server.exe   ← your existing llama.cpp build
::
:: ══════════════════════════════════════════════════════════════

title CricStats Launcher
color 0A
cls

echo.
echo  ==========================================
echo   ^>^>  CricStats ^| AI Cricket Stats Tracker
echo  ==========================================
echo.

:: ── Always run from the folder where this .bat lives ──────────
cd /d "%~dp0"

:: ══════════════════════════════════════════════════════════════
:: 1. AUTO-DETECT MODEL FILES IN .\models\
:: ══════════════════════════════════════════════════════════════

echo  [1/4] Scanning models\ folder...

if not exist "models\" (
    echo.
    echo  [ERROR] models\ folder not found next to start.bat
    echo          Create a models\ folder and put your GGUF files in it.
    echo.
    pause
    exit /b 1
)

set "MODEL_FILE="
set "MMPROJ_FILE="

:: Find first .gguf that is NOT an mmproj
for %%F in (models\*.gguf) do (
    echo %%F | findstr /i "mmproj" >nul
    if errorlevel 1 (
        if "!MODEL_FILE!"=="" set "MODEL_FILE=%%F"
    )
)

:: Find the mmproj file
for %%F in (models\*.gguf) do (
    echo %%F | findstr /i "mmproj" >nul
    if not errorlevel 1 (
        if "!MMPROJ_FILE!"=="" set "MMPROJ_FILE=%%F"
    )
)

if "!MODEL_FILE!"=="" (
    echo.
    echo  [ERROR] No model .gguf found in models\
    echo          Expected e.g.: models\gemma-3-4b-it-Q4_K_M.gguf
    echo.
    pause
    exit /b 1
)

echo  Model   : !MODEL_FILE!

if "!MMPROJ_FILE!"=="" (
    echo  MmProj  : NOT FOUND - image extraction will be disabled
    echo.
    echo  [WARN] Without an mmproj file the AI cannot read scorecard images.
    echo         Expected e.g.: models\mmproj-gemma-3-4b-it-f16.gguf
    echo         Continuing in text-only / demo mode...
    echo.
    timeout /t 4 /nobreak >nul
) else (
    echo  MmProj  : !MMPROJ_FILE!
)
echo.

:: ══════════════════════════════════════════════════════════════
:: 2. LOCATE llama-server.exe
::    Checks: .\llama-server\llama-server.exe  first
::    Then  : .\llama-server.exe
:: ══════════════════════════════════════════════════════════════

echo  [2/4] Locating llama-server.exe...

set "LLAMA_EXE="

if exist "llama-server\llama-server.exe" (
    set "LLAMA_EXE=llama-server\llama-server.exe"
    goto :found_llama
)

if exist "llama-server.exe" (
    set "LLAMA_EXE=llama-server.exe"
    goto :found_llama
)

echo.
echo  [ERROR] llama-server.exe not found.
echo          Looked in:
echo            .\llama-server\llama-server.exe
echo            .\llama-server.exe
echo.
pause
exit /b 1

:found_llama
echo  Found   : !LLAMA_EXE!
echo.

:: ══════════════════════════════════════════════════════════════
:: 3. CHECK PYTHON
:: ══════════════════════════════════════════════════════════════

echo  [3/4] Checking Python...

python --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  [ERROR] Python not found in PATH.
    echo          Install from https://python.org
    echo          Tick "Add Python to PATH" during install.
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%V in ('python --version 2^>^&1') do echo  Found   : %%V
echo.

:: ══════════════════════════════════════════════════════════════
:: 4. PYTHON VIRTUAL ENV + DEPENDENCIES
:: ══════════════════════════════════════════════════════════════

echo  [4/4] Setting up Python environment...

if not exist "venv\Scripts\activate.bat" (
    echo  Creating virtual environment ^(first run only, takes ~30s^)...
    python -m venv venv
    if errorlevel 1 (
        echo  [ERROR] Could not create virtual environment.
        pause
        exit /b 1
    )
)

call venv\Scripts\activate.bat

echo  Installing / verifying dependencies...
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt
if errorlevel 1 (
    echo  [ERROR] pip install failed. Check your internet connection.
    pause
    exit /b 1
)
echo  Dependencies OK
echo.

:: ══════════════════════════════════════════════════════════════
:: 5. LAUNCH llama-server IN A SEPARATE WINDOW
:: ══════════════════════════════════════════════════════════════

echo  ==========================================
echo   Launching llama-server on port 8080...
echo  ==========================================
echo.

if not "!MMPROJ_FILE!"=="" (
    start "llama-server [CricStats]" cmd /k ^
        "!LLAMA_EXE! -m !MODEL_FILE! --mmproj !MMPROJ_FILE! -c 4096 --port 8080 --host 127.0.0.1 -ngl 99"
) else (
    start "llama-server [CricStats]" cmd /k ^
        "!LLAMA_EXE! -m !MODEL_FILE! -c 4096 --port 8080 --host 127.0.0.1 -ngl 99"
)

echo  Waiting for model to load (up to 60 seconds)...
echo.

set /a TRIES=0
:wait_loop
timeout /t 3 /nobreak >nul
set /a TRIES+=1
curl -s --max-time 2 http://127.0.0.1:8080/health >nul 2>&1
if not errorlevel 1 goto :llama_ready
if !TRIES! LSS 20 goto :wait_loop

echo  [WARN] llama-server is taking longer than expected.
echo         Starting the app anyway - check the llama-server window.
echo.
goto :start_flask

:llama_ready
echo  llama-server READY at http://localhost:8080
echo.

:: ══════════════════════════════════════════════════════════════
:: 6. OPEN BROWSER THEN START FLASK
:: ══════════════════════════════════════════════════════════════

:start_flask
echo  ==========================================
echo   Launching CricStats on port 5050...
echo  ==========================================
echo.

start "" "http://localhost:5050"
echo  Browser opening at http://localhost:5050
echo.
echo  ==========================================
echo   BOTH SERVERS ARE RUNNING
echo.
echo   CricStats app  ->  http://localhost:5050
echo   llama-server   ->  http://localhost:8080
echo.
echo   Press Ctrl+C in this window to stop Flask.
echo   Close the llama-server window separately.
echo  ==========================================
echo.

python app.py

echo.
echo  Flask app stopped.
echo  Close the llama-server window if still open.
pause
