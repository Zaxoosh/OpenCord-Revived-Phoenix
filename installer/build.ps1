<#
 * OpenCord, a Discord client mod
 * Copyright (c) 2026 OpenCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
#>
param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\dist'),
    # Also bundle the in-progress plugins in plugins/dev. Release builds leave this off.
    [switch]$IncludeDev
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$setup = Join-Path ([IO.Directory]::CreateDirectory($OutputDirectory).FullName) 'OpenCord-Revived-Phoenix-Setup-x64.exe'
$pluginDirectories = @(Join-Path $root 'plugins')
if ($IncludeDev) { $pluginDirectories += Join-Path $root 'plugins\dev' }
$plugins = @($pluginDirectories | ForEach-Object { Get-ChildItem -LiteralPath $_ -Filter 'opencord-*.js' -File } | Sort-Object Name)
if ($plugins.Count -eq 0) { throw 'The OpenCord plugin files are missing.' }

$compilerArgs = @(
    '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+'
    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:Microsoft.CSharp.dll'
    '/reference:System.Net.Http.dll', '/reference:System.Web.Extensions.dll'
    "/reference:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\UIAutomationClient.dll"
    "/reference:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\UIAutomationTypes.dll"
    "/reference:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF\WindowsBase.dll"
    "/win32manifest:$PSScriptRoot\app.manifest", "/win32icon:$root\assets\phoenix-taskbar.ico"
    "/resource:$root\assets\phoenix-taskbar.ico,OpenCord.Brand.phoenix-taskbar.ico"
    "/resource:$root\assets\phoenix-mark.png,OpenCord.Brand.phoenix-mark.png"
    "/out:$setup", "$PSScriptRoot\Setup.cs", "$PSScriptRoot\Bootstrap.cs", "$PSScriptRoot\ShellBranding.cs"
    "$PSScriptRoot\JumpToLatest.cs", "$PSScriptRoot\ScreenShareShortcut.cs", "$PSScriptRoot\Updater.cs"
)
foreach ($plugin in $plugins) {
    $compilerArgs += "/resource:$($plugin.FullName),OpenCord.Plugins.$($plugin.Name)"
}

& $compiler @compilerArgs
if ($LASTEXITCODE -ne 0) { throw "Installer compilation failed with exit code $LASTEXITCODE." }

$hash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash.ToLowerInvariant()
"{0}  {1}" -f $hash, (Split-Path -Leaf $setup) | Set-Content -LiteralPath "$setup.sha256" -Encoding ascii
Write-Output $setup
