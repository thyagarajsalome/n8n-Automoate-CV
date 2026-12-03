@echo off
title n8n CV Tailoring Server (http://localhost:5678)
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-n8n.ps1"
pause
