# recover-dsh.ps1 - try to restore the original DSH from plugin backups and quarantine the plugin
#
# Use when: DSH no longer starts because of host patches or an unpacked dir, and resources\app.asar.bak still exists.
# Principles:
#   1. Never delete user sessions, credentials, or workspace data;
#   2. Restore the original app.asar and verify its hash, then move the unpacked app dir off the load path;
#   3. Do not delete plugin dirs; move them into $DSH_HOME\plugin-backups for manual cleanup later;
#   4. Does not depend on the plugin JS running (this script is pure PowerShell).
#
# Usage (run in PowerShell or cmd, with DSH closed; -ForceClose can close it automatically):
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1 -DryRun
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1 -ForceClose
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\recover-dsh.ps1 -KeepPlugin
param(
  [string]$InstallDir = "",
  [string]$DshHome = "",
  [string]$Profile = "desktop",
  [switch]$DryRun,
  [switch]$ForceClose,
  [switch]$KeepPlugin
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-infinite-gen-n"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
# Release the plugin directory as CWD before it is moved into plugin-backups.
try { Set-Location -LiteralPath ([System.IO.Path]::GetTempPath()) } catch {}

function Step([string]$m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Cyan }
function Ok([string]$m) { Write-Host "    [OK] $m" -ForegroundColor Green }
function Warn([string]$m) { Write-Host "    [!]  $m" -ForegroundColor Yellow }
function Info([string]$m) { Write-Host "    $m" }

function Get-Sha256Hex([string]$file) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $stream = [System.IO.File]::OpenRead($file)
  try {
    return ([System.BitConverter]::ToString($sha.ComputeHash($stream))).Replace("-", "")
  } finally {
    $stream.Dispose()
    $sha.Dispose()
  }
}

function Get-ExistingInstallDirs {
  if ($InstallDir) {
    $explicit = [System.IO.Path]::GetFullPath($InstallDir).TrimEnd("\")
    if (Test-Path -LiteralPath (Join-Path $explicit "resources")) { return @($explicit) }
    throw "Invalid install directory (missing resources): $InstallDir"
  }
  $cands = @()
  if ($env:DSH_DESKTOP_INSTALL) { $cands += $env:DSH_DESKTOP_INSTALL }
  if ($env:LOCALAPPDATA) {
    $cands += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness")
    $cands += (Join-Path $env:LOCALAPPDATA "Programs\DSH Desktop")
  }
  if ($env:ProgramFiles) {
    $cands += (Join-Path $env:ProgramFiles "DeepSeek Harness")
    $cands += (Join-Path $env:ProgramFiles "DSH Desktop")
  }
  foreach ($key in @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
  )) {
    try {
      Get-ItemProperty $key -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -match "DeepSeek Harness|DSH Desktop" -and $_.InstallLocation } |
        ForEach-Object { $cands += [string]$_.InstallLocation }
    } catch {}
  }
  foreach ($p in @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    $_.ExecutablePath -and $_.Name -match "DeepSeek Harness|DSH Desktop"
  })) {
    try { $cands += Split-Path -Parent $p.ExecutablePath } catch {}
  }
  $seen = @{}
  $out = @()
  foreach ($c in $cands) {
    if (-not $c) { continue }
    try { $full = [System.IO.Path]::GetFullPath($c).TrimEnd("\") } catch { continue }
    $k = $full.ToLowerInvariant()
    if ($seen.ContainsKey($k)) { continue }
    $seen[$k] = $true
    if (Test-Path -LiteralPath (Join-Path $full "resources")) { $out += $full }
  }
  return $out
}

function Restore-HostInstall([string]$root) {
  $res = Join-Path $root "resources"
  $asar = Join-Path $res "app.asar"
  $bak = $asar + ".bak"
  $appDir = Join-Path $res "app"
  Step "Checking desktop install directory: $root"

  $hasBak = Test-Path -LiteralPath $bak
  $hasAsar = Test-Path -LiteralPath $asar
  if (-not $hasBak -and -not $hasAsar) {
    Warn "No app.asar or app.asar.bak found; skipping this directory (not a recognized unpacked install)"
    return $false
  }

  if ($hasBak -and -not $hasAsar) {
    if ($DryRun) {
      Ok "DRY-RUN: would copy original backup app.asar.bak -> app.asar and verify its hash"
    } else {
      $tmp = Join-Path $res ("app.asar.recover-" + $Stamp + ".tmp")
      Copy-Item -LiteralPath $bak -Destination $tmp -Force
      $hashBak = Get-Sha256Hex $bak
      $hashTmp = Get-Sha256Hex $tmp
      if ($hashBak -ne $hashTmp) {
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
        throw "Restored app.asar copy hash mismatch: $tmp"
      }
      Move-Item -LiteralPath $tmp -Destination $asar -Force
      Ok "Restored original app.asar (SHA256 $($hashBak.Substring(0, 16))...)"
    }
  } elseif ($hasAsar) {
    Ok "app.asar already exists; keeping the official archive load priority"
  } else {
    Warn "Unexpected state (only app.asar.bak present); nothing changed"
    return $false
  }

  if (Test-Path -LiteralPath $appDir) {
    $dest = Join-Path $res ("app.infinite-gen-n-recovered-" + $Stamp)
    $n = 1
    while (Test-Path -LiteralPath $dest) { $dest = Join-Path $res ("app.infinite-gen-n-recovered-" + $Stamp + "-" + $n); $n++ }
    if ($DryRun) {
      Ok "DRY-RUN: would move unpacked dir off the load path: $appDir -> $dest"
    } else {
      try {
        Move-Item -LiteralPath $appDir -Destination $dest
        Ok "Unpacked dir quarantined: $dest"
      } catch {
        Warn "Unpacked dir could not be moved ($($_.Exception.Message)); Electron loads the official archive first when app.asar exists"
      }
    }
  } else {
    Ok "No unpacked app dir found; nothing to quarantine"
  }
  return $true
}

function Remove-PluginFromProfileJson([string]$profileDir) {
  $pj = Join-Path $profileDir "package.json"
  if (-not (Test-Path -LiteralPath $pj)) { Warn "profile package.json does not exist: $pj"; return }
  $raw = Get-Content -LiteralPath $pj -Raw -Encoding UTF8
  $json = $raw | ConvertFrom-Json
  $changed = $false
  foreach ($sec in @("dependencies", "devDependencies", "peerDependencies")) {
    $prop = $json.PSObject.Properties[$sec]
    if ($prop -and $prop.Value -and $prop.Value.PSObject.Properties.Name -contains $Plugin) {
      if ($DryRun) { Ok "DRY-RUN: would remove $Plugin from package.json.$sec" }
      else { $prop.Value.PSObject.Properties.Remove($Plugin); $changed = $true }
    }
  }
  if ($json.dsh -and $json.dsh.profile -and $json.dsh.profile.bundles) {
    $bundles = @($json.dsh.profile.bundles)
    if ($bundles -contains $Plugin) {
      if ($DryRun) { Ok "DRY-RUN: would remove $Plugin from dsh.profile.bundles" }
      else { $json.dsh.profile.bundles = @($bundles | Where-Object { $_ -ne $Plugin }); $changed = $true }
    }
  }
  if ($changed) {
    $backup = "$pj.infinite-gen-n-recovery-$Stamp.bak"
    Copy-Item -LiteralPath $pj -Destination $backup -Force
    [System.IO.File]::WriteAllText($pj, ($json | ConvertTo-Json -Depth 30), (New-Object System.Text.UTF8Encoding($false)))
    Ok "Removed $Plugin dependency/bundle entries from the profile (original backed up to $backup)"
  } else {
    Ok "No active $Plugin references remain in the profile package.json"
  }
}

function Quarantine-PluginDirs {
  $profileDir = Join-Path $DshHome "profiles\$Profile"
  $targets = @(
    (Join-Path $DshHome "plugins\$Plugin"),
    (Join-Path $DshHome "node_modules\$Plugin"),
    (Join-Path $profileDir "node_modules\$Plugin")
  )
  $backupRoot = Join-Path $DshHome "plugin-backups"
  $i = 0
  foreach ($t in $targets) {
    if (-not (Test-Path -LiteralPath $t)) { continue }
    $i++
    $dest = Join-Path $backupRoot ("recovered-" + $Plugin + "-" + $Stamp + "-" + $i)
    if ($DryRun) {
      Ok "DRY-RUN: would quarantine plugin directory: $t -> $dest"
      continue
    }
    try {
      if (-not (Test-Path -LiteralPath $backupRoot)) { New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null }
      Move-Item -LiteralPath $t -Destination $dest -Force
      Ok "Plugin directory quarantined: $dest"
    } catch {
      Warn "Quarantine failed ($($_.Exception.Message)): $t"
    }
  }
  if ($i -eq 0) { Ok "No installed plugin directories found" }
}

if (-not $DshHome) {
  if ($env:DSH_HOME) { $DshHome = $env:DSH_HOME }
  elseif ($env:USERPROFILE) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
  else { throw "Cannot locate DSH_HOME; pass -DshHome explicitly" }
}
if (-not (Test-Path -LiteralPath $DshHome)) { throw "DSH_HOME does not exist: $DshHome" }
$DshHome = (Resolve-Path -LiteralPath $DshHome).ProviderPath

try {
  Write-Host "DSH official recovery tool (plugin backup rollback)" -ForegroundColor White
  Write-Host "DSH_HOME = $DshHome"
  if ($DryRun) { Write-Host "Mode: DRY-RUN (no files will be changed)" -ForegroundColor Yellow }

  $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match "^(DeepSeek Harness|DSH Desktop)$" })
  if ($running.Count -gt 0) {
    if ($ForceClose -and -not $DryRun) {
      Step "Closing running DSH processes (-ForceClose)"
      $running | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue } catch {} }
      Start-Sleep -Milliseconds 800
      Ok "Requested exit for $($running.Count) DSH process(es)"
    } elseif (-not $DryRun) {
      throw "DSH is running. Fully quit DSH before running this script, or pass -ForceClose to let it close DSH."
    } else {
      Warn "DSH is running; it must be exited before the real recovery (-ForceClose can close it automatically)"
    }
  }

  $installs = @(Get-ExistingInstallDirs)
  if ($installs.Count -eq 0) {
    throw "No DSH desktop install with a resources directory found. Pass -InstallDir to specify the install directory."
  }
  $restored = 0
  foreach ($dir in $installs) {
    if (Restore-HostInstall $dir) { $restored++ }
  }
  if ($restored -eq 0) {
    throw "No install directory could be restored from app.asar.bak; reinstall program files with the official DSH installer."
  }

  if ($KeepPlugin) {
    Step "Keeping the plugin (-KeepPlugin)"
    Warn "Official host restored, but the plugin is still in the profile; the next launch may re-apply host patches."
  } else {
    Step "Quarantining the plugin so host patches are not re-applied on launch"
    $profileDir = Join-Path $DshHome "profiles\$Profile"
    Remove-PluginFromProfileJson $profileDir
    Quarantine-PluginDirs
  }

  Write-Host ""
  if ($DryRun) {
    Write-Host "DRY-RUN complete: the above are the actions that would run; no files were changed." -ForegroundColor Yellow
  } else {
    Write-Host "RECOVERY-OK: attempted to restore the original DSH and quarantine the plugin. Restart DSH." -ForegroundColor Green
    Write-Host "If DSH still fails to start, reinstall program files with the official DSH installer (sessions and credentials in ~/.dsh are kept)."
  }
  exit 0
} catch {
  Write-Host ""
  Write-Host "[X] Recovery failed: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "    Alternatively reinstall the program directory with the official DSH installer; user sessions remain in $DshHome\sessions."
  exit 1
}
