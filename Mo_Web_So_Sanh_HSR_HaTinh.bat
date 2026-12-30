@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang khoi dong Web So sanh Phuong an HSR Ha Tinh tai http://localhost:8788 ...
start "" "http://localhost:8788/index.html"
python -m http.server 8788
