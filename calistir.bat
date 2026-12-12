@echo off
rem Isletme Radari - Windows'ta cift tiklayarak calistirma
chcp 65001 >nul
cd /d "%~dp0"

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo Python bulunamadi. https://www.python.org/downloads/ adresinden kurun
  echo ve kurulumda "Add python.exe to PATH" kutusunu isaretleyin.
  pause
  exit /b 1
)

%PY% -c "import requests, pyarrow, openpyxl, yaml, jinja2" >nul 2>nul
if errorlevel 1 (
  echo Gerekli paketler kuruluyor, bu bir kez yapilir...
  %PY% -m pip install -r requirements.txt
  if errorlevel 1 (
    echo Paketler kurulamadi. Internet baglantinizi kontrol edip tekrar deneyin.
    pause
    exit /b 1
  )
)

%PY% isletme_bul.py %*
if errorlevel 1 pause
