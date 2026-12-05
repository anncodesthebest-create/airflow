@echo off
REM AIRFLOW Windows Executable Builder
REM Run on Windows 10/11 (64-bit) with Python 3.11 or 3.12 installed.

setlocal
echo [AIRFLOW] Creating virtual environment...
python -m venv .venv
call .venv\Scripts\activate.bat

echo [AIRFLOW] Installing production dependencies...
pip install --upgrade pip
pip install -r requirements.txt

echo [AIRFLOW] Running automated test suite...
set PYTHONPATH=..
python -m unittest discover -s tests -v
if errorlevel 1 (
    echo [AIRFLOW] Tests failed. Aborting build.
    exit /b 1
)

echo [AIRFLOW] Packaging AIRFLOW.exe via PyInstaller...
pyinstaller --clean --noconfirm airflow.spec

echo [AIRFLOW] Build complete: dist\AIRFLOW.exe
endlocal
