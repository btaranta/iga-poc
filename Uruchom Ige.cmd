@echo off
cd /d "%~dp0"
node start.mjs
start "" "http://127.0.0.1:8191/"
