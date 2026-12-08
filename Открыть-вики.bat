@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js не найден. Установи Node.js 18 или новее.
  pause
  exit /b 1
)

echo Запускаю локальную вики. Браузер откроется сам.
echo Чтобы остановить, закрой это окно или нажми Ctrl+C.
node src\serve.mjs
pause
