# Build the optional local Windows speech recogniser with .NET Framework.
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$speech = Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\System.Speech\v4.0_4.0.0.0__31bf3856ad364e35\System.Speech.dll'
if (!(Test-Path -LiteralPath $compiler) -or !(Test-Path -LiteralPath $speech)) {
    throw 'The .NET Framework speech libraries and C# compiler are required to build dictation.'
}
$source = Join-Path $PSScriptRoot 'Dictate.cs'
$support = Join-Path (Split-Path -Parent $PSScriptRoot) 'support'
[IO.Directory]::CreateDirectory($support) | Out-Null
$target = Join-Path $support 'AstraDictate.exe'
& $compiler /nologo /target:exe /platform:x64 /optimize+ "/reference:$speech" "/out:$target" $source
if ($LASTEXITCODE) { throw 'AstraDictate build failed.' }
