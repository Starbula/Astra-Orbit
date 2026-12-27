# Check a private copy of the portable build. Never open the user's database.
$ErrorActionPreference = 'Stop'
$versionLine = Select-String -LiteralPath (Join-Path $PSScriptRoot 'app\release_info.py') -Pattern '^VERSION = "([0-9.]+)"$'
if (!$versionLine) { throw 'Release version missing.' }
$version = $versionLine.Matches[0].Groups[1].Value
$source = Join-Path $PSScriptRoot "release\Astra-Orbit-$version.exe"
if (!(Test-Path -LiteralPath $source -PathType Leaf)) { throw 'Run build.ps1 before checking the portable app.' }

$base = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).ProviderPath
$name = 'Astra portable check ' + [guid]::NewGuid().ToString('N')
$folder = [IO.Directory]::CreateDirectory((Join-Path $base $name)).FullName
$process = $null
try {
    $exe = Join-Path $folder 'Astra.exe'
    Copy-Item -LiteralPath $source -Destination $exe
    $process = Start-Process -FilePath $exe -ArgumentList '--verify-portable' -WorkingDirectory $folder -WindowStyle Hidden -PassThru
    if (!$process.WaitForExit(90000)) { throw "Portable check timed out. Inspect $folder" }
    if ($process.ExitCode -ne 0) { throw "Portable app exited with code $($process.ExitCode)." }
    $report = Join-Path $folder 'AstraWorkData\data\portable-check.json'
    $check = Get-Content -LiteralPath $report -Raw -Encoding UTF8 | ConvertFrom-Json
    if (!$check.session -or !$check.join -or $check.agents -ne 6 -or $check.assets.Count -ne 6 -or ($check.assets -contains 0)) {
        throw 'The portable window, preview or manual prompt did not pass verification.'
    }
    $bridge = Join-Path $folder 'AstraWorkData\tools\AstraBridge.exe'
    $info = & $bridge sessions | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $info.session -ne $check.session) {
        throw 'The exported bridge and the desktop disagree about the selected session.'
    }
    Write-Host 'PASS portable window, six stars, manual prompt and bridge session.'
}
finally {
    # Only remove the unique test directory created here, after the app exits.
    $actual = (Resolve-Path -LiteralPath $folder).ProviderPath
    $expected = [IO.Path]::GetFullPath((Join-Path $base $name))
    $item = Get-Item -LiteralPath $actual
    if ($actual -eq $expected -and $item.Name -eq $name -and
        !($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -and
        (!$process -or $process.HasExited)) {
        Remove-Item -LiteralPath $actual -Recurse -Force
    }
}
