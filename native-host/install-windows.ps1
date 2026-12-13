param(
  [Parameter(Mandatory = $true)]
  [string]$ExtensionId
)

$ErrorActionPreference = 'Stop'
if ($ExtensionId -notmatch '^[a-p]{32}$') {
  throw "Invalid Chromium extension ID format: $ExtensionId"
}

$hostDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$cmdPath = Join-Path $hostDir 'com.pageforge.helper.cmd'
$manifestOut = Join-Path $hostDir 'com.pageforge.helper.installed.json'

"@echo off`r`n`"$nodeExe`" `"$hostDir\host.mjs`"`r`n" | Set-Content -Path $cmdPath -Encoding ASCII

$manifest = @{
  name = 'com.pageforge.helper'
  description = 'Optional PageForge local Node helper (allowlisted actions only)'
  path = $cmdPath
  type = 'stdio'
  allowed_origins = @("chrome-extension://$ExtensionId/")
} | ConvertTo-Json -Depth 4
$manifest | Set-Content -Path $manifestOut -Encoding UTF8

$regPaths = @(
  'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.pageforge.helper',
  'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\com.pageforge.helper'
)
foreach ($regPath in $regPaths) {
  New-Item -Path $regPath -Force | Out-Null
  Set-ItemProperty -Path $regPath -Name '(default)' -Value $manifestOut
}

Write-Host "Installed optional com.pageforge.helper for Chrome and Edge (HKCU) -> $manifestOut"
