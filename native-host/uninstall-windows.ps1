$ErrorActionPreference = 'Stop'

$hostDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cmdPath = Join-Path $hostDir 'com.pageforge.helper.cmd'
$manifestOut = Join-Path $hostDir 'com.pageforge.helper.installed.json'

foreach ($regPath in @(
  'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.pageforge.helper',
  'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\com.pageforge.helper'
)) {
  if (Test-Path $regPath) {
    Remove-Item -Path $regPath -Recurse -Force
  }
}

foreach ($file in @($cmdPath, $manifestOut)) {
  if (Test-Path $file) { Remove-Item -Path $file -Force }
}

Write-Host 'Uninstalled optional com.pageforge.helper from HKCU registry and local wrappers.'
