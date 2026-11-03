@echo off
chcp 65001 >nul
title Gestão ADM Reforço
cd /d "%~dp0"
set HOST=0.0.0.0

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e execute este arquivo novamente.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias, aguarde...
  call npm install
)

echo Iniciando o sistema... o navegador abrira em instantes.
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
call npm start
pause