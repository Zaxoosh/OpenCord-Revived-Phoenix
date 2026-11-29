<#
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
#>
param([string]$OutputDirectory = (Join-Path $PSScriptRoot '..\dist'))

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$setup = Join-Path ([IO.Directory]::CreateDirectory($OutputDirectory).FullName) 'OpenCord-Revived-Phoenix-Setup-x64.exe'
$plugins = @(Get-ChildItem -LiteralPath (Join-Path $root 'plugins') -Filter 'opencord-*.js' -File | Sort-Object Name)
if ($plugins.Count -eq 0) { throw 'The OpenCord plugin files are missing.' }

$compilerArgs = @(
    '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+'
    '/reference:System.Windows.Forms.dll', '/reference:Microsoft.CSharp.dll'
    "/win32manifest:$PSScriptRoot\app.manifest", "/win32icon:$root\assets\opencord-symbol-dark.ico"
    "/out:$setup", "$PSScriptRoot\Setup.cs"
)
foreach ($plugin in $plugins) {
    $compilerArgs += "/resource:$($plugin.FullName),OpenCord.Plugins.$($plugin.Name)"
}

& $compiler @compilerArgs
if ($LASTEXITCODE -ne 0) { throw "Installer compilation failed with exit code $LASTEXITCODE." }

$hash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash.ToLowerInvariant()
"{0}  {1}" -f $hash, (Split-Path -Leaf $setup) | Set-Content -LiteralPath "$setup.sha256" -Encoding ascii
Write-Output $setup
