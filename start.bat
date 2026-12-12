@echo off
title G.U.L.P - Project Hail Coding
cd /d "%~dp0"
python --version >nul 2>nul
if errorlevel 1 (
  echo Python 3.10 or newer was not found.
  echo Install it from python.org and tick "Add python.exe to PATH".
  pause
  exit /b 1
)
if not exist .venv\Scripts\activate.bat python -m venv .venv
call .venv\Scripts\activate.bat
pip install -q -r requirements.txt
python server.py
pause
