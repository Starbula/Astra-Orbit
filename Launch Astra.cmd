@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "CHECK="
if /I "%~1"=="--check" set "CHECK=--check"
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -I -B dev_start.py %CHECK%
) else (
    python.exe -I -B dev_start.py %CHECK%
)
set "CODE=%errorlevel%"
popd
if not "%CODE%"=="0" (
    echo Check the Windows setup instructions in README.md.
    if not defined CHECK pause
)
exit /b %CODE%
