# Windows 64-bit build. Install requirements-build.txt with the selected Python first.
[CmdletBinding()]
param(
    [string]$Python,
    [switch]$Worker,
    [switch]$WithWork,
    [switch]$WithDictation
)
$ErrorActionPreference = 'Stop'
if ($Worker -and ($WithDictation -or $WithWork)) {
    throw 'Choose -Worker for the bridge alone or -WithDictation for the full speech-enabled app.'
}
if (-not $Python) {
    $Python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $Python -PathType Leaf)) { $Python = 'python.exe' }
}
$Python = (Get-Command $Python -CommandType Application -ErrorAction Stop).Source
$oldCache = $env:PYINSTALLER_CONFIG_DIR
Push-Location -LiteralPath $PSScriptRoot
try {
    $env:PYINSTALLER_CONFIG_DIR = Join-Path $PSScriptRoot 'pack\cache'
    & $Python -B -c 'import PyInstaller, PySide6, PIL, sys, winreg; sys.exit(0 if sys.maxsize > 2**32 else 1)'
    if ($LASTEXITCODE) {
        throw 'Use 64-bit Python for Windows and install requirements-build.txt before building.'
    }

    # Always rebuild the local helper to match the current application protocol.
    & $Python -B -m PyInstaller --noconfirm --clean --log-level WARN `
        --onefile --console --name AstraBridge --specpath pack --distpath support `
        --workpath pack\tmp --exclude-module tkinter --exclude-module PySide6 `
        --exclude-module pytest --exclude-module numpy --exclude-module PIL `
        --exclude-module PyQt6 app\cli_wrapper.py
    if ($LASTEXITCODE) { throw 'AstraBridge build failed.' }
    if ($Worker) { return }

    $specArgs = @()
    if ($WithDictation -or $WithWork) { $specArgs += '--' }
    if ($WithWork) { $specArgs += '--with-work' }
    if ($WithDictation) {
        & .\speech\build.ps1
        $specArgs += '--with-dictation'
    }
    & $Python -B -m PyInstaller --noconfirm --clean --log-level WARN `
        --distpath release --workpath pack\tmp Portable.spec @specArgs
    if ($LASTEXITCODE) { throw 'Astra Orbit build failed.' }
    Write-Host "Portable app built in $PSScriptRoot\release"
}
finally {
    Pop-Location
    $env:PYINSTALLER_CONFIG_DIR = $oldCache
}
