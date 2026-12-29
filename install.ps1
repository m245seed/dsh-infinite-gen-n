# install.ps1 — 安装 / 更新 / 回滚 dsh-infinite-gen-n（无限N代）
#
# 用法（在仓库目录里执行）：
#   .\install.ps1                        # 从当前目录安装（推荐）
#   .\install.ps1 -LocalZip .\dsh-infinite-gen-n-1.1.0.zip   # 离线包安装
#   .\install.ps1 -Profile web           # 装到 web profile
#   .\install.ps1 -DryRun                # 只检查，不落盘
#   .\install.ps1 -ListBackups           # 列出可回滚点
#   .\install.ps1 -Restore 20261020-235501
#
# 设计原则：先备份、后覆盖；每一步都回读；失败即停，不留半装状态。
param(
  [string]$Profile = "desktop",
  [string]$DshHome = "",
  [string]$LocalZip = "",
  [switch]$DryRun,
  [switch]$Force,
  [switch]$NoBackup,
  [switch]$ListBackups,
  [string]$Restore = "",
  [switch]$Doctor
)

$ErrorActionPreference = "Stop"
$Plugin = "dsh-infinite-gen-n"

function Step($m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "    [OK] $m" -ForegroundColor Green }
function Warn($m) { Write-Host "    [!]  $m" -ForegroundColor Yellow }
function Die($m)  { Write-Host "    [X]  $m" -ForegroundColor Red; exit 3 }

function Get-Sha256($path) {
  (Get-FileHash -Algorithm SHA256 -Path $path).Hash.ToLowerInvariant()
}

# 逐文件复制并回读哈希：避免 Copy-Item -Recurse 在 lib\host-patch 这类多文件目录静默漏拷。
function Copy-TreeVerified([string]$source, [string]$destination) {
  if (Test-Path $destination) { Remove-Item -LiteralPath $destination -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $destination | Out-Null
  $sourceRoot = (Resolve-Path -LiteralPath $source).ProviderPath.TrimEnd('\')
  $files = Get-ChildItem -LiteralPath $source -Recurse -File -Force
  foreach ($file in $files) {
    $relative = $file.FullName.Substring($sourceRoot.Length).TrimStart('\')
    $target = Join-Path $destination $relative
    $parent = Split-Path -Parent $target
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    Copy-Item -LiteralPath $file.FullName -Destination $target -Force
    if ((Get-Sha256 $file.FullName) -ne (Get-Sha256 $target)) { Die "Copy verification failed: $relative" }
  }
}

# DSH 0.2.2+ 的 profile 由 pnpm 管理：只把插件目录塞进 profile\node_modules 不会进入
# package.json / dsh.profile.bundles，下次 pnpm install 还会清掉。这里统一走官方
# `dsh plugin --profile <name> add <path>`，由 DSH 维护依赖、组合包列表和锁文件。
function Find-DshInstallRoots {
  $roots = @()
  if ($env:DSH_DESKTOP_INSTALL) { $roots += $env:DSH_DESKTOP_INSTALL }
  if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness") }
  if ($env:ProgramFiles) {
    $roots += (Join-Path $env:ProgramFiles "DeepSeek Harness")
    $roots += (Join-Path $env:ProgramFiles "deepseek")
  }
  $pf86 = [Environment]::GetEnvironmentVariable("ProgramFiles(x86)")
  if ($pf86) {
    $roots += (Join-Path $pf86 "DeepSeek Harness")
    $roots += (Join-Path $pf86 "deepseek")
  }
  foreach ($d in @("D:", "E:", "C:")) {
    if (Test-Path "$d\Program Files (x86)\deepseek") { $roots += "$d\Program Files (x86)\deepseek" }
    if (Test-Path "$d\Program Files (x86)\DeepSeek Harness") { $roots += "$d\Program Files (x86)\DeepSeek Harness" }
    if (Test-Path "$d\Program Files\deepseek") { $roots += "$d\Program Files\deepseek" }
    if (Test-Path "$d\Program Files\DeepSeek Harness") { $roots += "$d\Program Files\DeepSeek Harness" }
  }
  try {
    Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'DeepSeek|DSH' } | ForEach-Object {
      if ($_.Path) { $roots += (Split-Path -Parent $_.Path) }
    }
  } catch {}
  return $roots | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique
}

function Get-DshBundledPnpm {
  $candidates = @()
  if ($DshHome) {
    $rtHome = Join-Path $DshHome "dsh-runtimes\dsh-primary-runtime\dependencies"
    foreach ($nodeRel in @("node\bin\node.exe", "node\node.exe")) {
      $candidates += @{
        Node = Join-Path $rtHome $nodeRel
        Pnpm = @(
          (Join-Path $rtHome "pnpm\bin\pnpm.mjs"),
          (Join-Path $rtHome "pnpm\bin\pnpm.cjs")
        )
      }
    }
  }
  foreach ($root in (Find-DshInstallRoots)) {
    $rtApp = Join-Path $root "resources\runtime\primary-runtime\dependencies"
    foreach ($nodeRel in @("node\bin\node.exe", "node\node.exe")) {
      $candidates += @{
        Node = Join-Path $rtApp $nodeRel
        Pnpm = @(
          (Join-Path $rtApp "pnpm\bin\pnpm.mjs"),
          (Join-Path $rtApp "pnpm\bin\pnpm.cjs")
        )
      }
    }
  }
  foreach ($c in $candidates) {
    if (-not (Test-Path $c.Node)) { continue }
    foreach ($p in $c.Pnpm) {
      if (Test-Path $p) { return @{ File = $c.Node; Prefix = @($p) } }
    }
  }
  $pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
  if ($pnpm) { return @{ File = $pnpm.Source; Prefix = @() } }
  foreach ($pbin in @(
    (Join-Path $env:LOCALAPPDATA "pnpm\pnpm.exe"),
    (Join-Path $env:APPDATA "npm\pnpm.cmd"),
    (Join-Path $env:USERPROFILE ".local\share\pnpm\pnpm.exe")
  )) {
    if ($pbin -and (Test-Path $pbin)) { return @{ File = $pbin; Prefix = @() } }
  }
  $corepack = Get-Command corepack -ErrorAction SilentlyContinue
  if ($corepack) { return @{ File = $corepack.Source; Prefix = @("pnpm") } }
  return $null
}

function Get-DshCommand {
  $cmd = Get-Command dsh -ErrorAction SilentlyContinue
  if ($cmd) { return @{ File = $cmd.Source; Prefix = @() } }
  if ($env:DSH_NODE_EXECUTABLE -and $env:DSH_INSTALL_DIR) {
    return @{
      File = $env:DSH_NODE_EXECUTABLE
      Prefix = @((Join-Path $env:DSH_INSTALL_DIR "lib\bin.js"))
    }
  }
  foreach ($root in (Find-DshInstallRoots)) {
    $cli = Join-Path $root "resources\runtime\cli\bin\dsh.cmd"
    if (Test-Path $cli) { return @{ File = $cli; Prefix = @() } }
  }
  Die "dsh command not found. Add dsh to PATH, install the DeepSeek Harness desktop app, or set DSH_NODE_EXECUTABLE + DSH_INSTALL_DIR"
}

function Invoke-DshPluginAdd([string]$pluginDir) {
  # DSH Desktop 的 desktop profile 由 Electron 独占，CLI 拒绝 `dsh plugin --profile desktop`；
  # 优先使用 DSH 自带的 pnpm（免全局安装且锁文件版本一致），找不到再回退系统 PATH 中的 pnpm。
  if ($Profile.ToLowerInvariant() -eq "desktop") {
    $pnpmCmd = Get-DshBundledPnpm
    if ($null -eq $pnpmCmd) { Die "pnpm not found (no bundled DSH pnpm detected, and no pnpm on the system PATH). Confirm DeepSeek Harness is installed, or install pnpm and try again" }
    $relSpec = "file:../../plugins/$Plugin"
    $pnpmArgs = @($pnpmCmd.Prefix) + @("add", "--force", "--ignore-workspace-root-check", $relSpec)
    Push-Location $profileDir
    try {
      & $pnpmCmd.File @pnpmArgs
      if ($LASTEXITCODE -ne 0) { Die "pnpm add failed (exit $LASTEXITCODE)" }
    } finally { Pop-Location }
    return
  }
  $dsh = Get-DshCommand
  $arguments = @($dsh.Prefix) + @("plugin", "--profile", $Profile, "add", $pluginDir)
  $oldDshHome = $env:DSH_HOME
  $env:DSH_HOME = $DshHome
  try {
    & $dsh.File @arguments
    if ($LASTEXITCODE -ne 0) { Die "dsh plugin add failed (exit $LASTEXITCODE)" }
  } finally {
    if ($null -eq $oldDshHome) { Remove-Item Env:DSH_HOME -ErrorAction SilentlyContinue }
    else { $env:DSH_HOME = $oldDshHome }
  }
}

function Sync-AgentsMd([string]$pluginRoot) {
  $helper = Join-Path $pluginRoot "lib\host-patch\agents-md.js"
  if (-not (Test-Path $helper)) { return }
  $nodeBin = $null
  $pnpmCmd = Get-DshBundledPnpm
  if ($null -ne $pnpmCmd -and $pnpmCmd.File -and $pnpmCmd.File -match 'node\.exe$' -and (Test-Path $pnpmCmd.File)) {
    $nodeBin = $pnpmCmd.File
  }
  if (-not $nodeBin) {
    $sysNode = Get-Command node -ErrorAction SilentlyContinue
    if ($sysNode) { $nodeBin = $sysNode.Source }
  }
  if (-not $nodeBin) { Warn "node not found; skipping automatic AGENTS.md sync (opening DSH and clicking One-click break will sync it)"; return }
  try {
    $out = & $nodeBin $helper sync $DshHome 2>$null
    if ($LASTEXITCODE -eq 0) { Ok "Synced the global instruction file: $DshHome\AGENTS.md" }
    else { Warn "AGENTS.md sync failed (the main install is unaffected; One-click break in the app will retry)" }
  } catch { Warn "AGENTS.md sync failed: $($_.Exception.Message)" }
}

function Ensure-ProfileBundle {
  $pj = Join-Path $profileDir "package.json"
  if (-not (Test-Path $pj)) { Die "Profile package.json not found: $pj" }
  $json = Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not ($json.PSObject.Properties.Name -contains "dsh") -or $null -eq $json.dsh) {
    $json | Add-Member -NotePropertyName "dsh" -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  if (-not ($json.dsh.PSObject.Properties.Name -contains "profile") -or $null -eq $json.dsh.profile) {
    $json.dsh | Add-Member -NotePropertyName "profile" -NotePropertyValue ([pscustomobject]@{}) -Force
  }
  $bundles = @()
  if (($json.dsh.profile.PSObject.Properties.Name -contains "bundles") -and $null -ne $json.dsh.profile.bundles) {
    $bundles = @($json.dsh.profile.bundles)
  }
  if ($bundles -notcontains $Plugin) {
    $json.dsh.profile | Add-Member -NotePropertyName "bundles" -NotePropertyValue (@($bundles + $Plugin)) -Force
    [System.IO.File]::WriteAllText($pj, ($json | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding($false)))
    Ok "Added $Plugin to dsh.profile.bundles"
  }
}

# ---- 0. 定位 DSH_HOME ----
if (-not $DshHome) {
  if ($env:DSH_HOME) { $DshHome = $env:DSH_HOME }
  elseif ($env:USERPROFILE) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
  else { Die "Could not locate DSH_HOME; pass it explicitly with -DshHome" }
}
$resolved = (Resolve-Path -LiteralPath $DshHome -ErrorAction SilentlyContinue)
if (-not $resolved) { Die "DSH_HOME does not exist: $DshHome (is DeepSeek Harness installed?)" }
$DshHome = $resolved.ProviderPath
Step "DSH_HOME = $DshHome"

$backupRoot = Join-Path $DshHome "plugin-backups"

# ---- 1. 只列回滚点 ----
if ($ListBackups) {
  if (-not (Test-Path $backupRoot)) { Warn "No backup points yet ($backupRoot does not exist)"; exit 0 }
  Get-ChildItem $backupRoot -Directory | Sort-Object Name -Descending | ForEach-Object {
    $ver = ""
    $pj = Join-Path $_.FullName "plugins\$Plugin\package.json"
    if (Test-Path $pj) { try { $ver = (Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {} }
    "{0}  v{1}" -f $_.Name, $ver
  }
  exit 0
}

# ---- 2. 插件目录与 profile ----
$pluginDir = Join-Path $DshHome "plugins\$Plugin"
$targets = @($pluginDir)
$profileDir = Join-Path $DshHome "profiles\$Profile"
if (-not (Test-Path $profileDir)) { Die "Profile not found: $profileDir (use -Profile to choose one, e.g. desktop)" }

# ---- 2.5 只读诊断 ----
if ($Doctor) {
  Step "Doctor (read-only diagnostics, no files changed)"
  $nodeExe = (Get-Command node -ErrorAction SilentlyContinue)
  "    Node           : " + $(if ($nodeExe) { (& node --version) } else { "not found (plugin requires >= 20)" })
  "    DSH_HOME       : $DshHome"
  "    profile        : $Profile"
  $bad = 0
  foreach ($t in $targets) {
    $pj = Join-Path $t "package.json"
    if (-not (Test-Path $pj)) { "    [missing] $t"; $bad++; continue }
    $v = try { (Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "?" }
    $sha = if (Test-Path (Join-Path $t "index.js")) { (Get-Sha256 (Join-Path $t "index.js")).Substring(0, 12) } else { "no index.js" }
    $nz = if (Test-Path (Join-Path $t "normalize.js")) { "yes" } else { "no" }
    $mg = if (Test-Path (Join-Path $t "spoof-engine\index.js")) { "yes" } else { "no" }
    "    [ok] $t  v$v  index.js=$sha  normalize.js=$nz  merge=$mg"
    if ($nz -ne "yes") { $bad++ }
    if ($mg -ne "yes") { $bad++ }
  }
  $vers = @($targets | ForEach-Object {
      $pj = Join-Path $_ "package.json"
      if (Test-Path $pj) { try { (Get-Content $pj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "?" } }
    })
  $uniq = @($vers | Sort-Object -Unique)
  if ($uniq.Count -gt 1) { "    [!] Plugin directory versions differ: " + ($uniq -join ", "); $bad++ }
  if (Test-Path $backupRoot) { "    Backups         : " + (@(Get-ChildItem $backupRoot -Directory).Count) + " ($backupRoot)" } else { "    Backups         : none" }
  $varDir = Join-Path $targets[0] "prompts\variants"
  if (Test-Path $varDir) { "    Prompt variants : " + (@(Get-ChildItem $varDir -File).Count) }
  if ($bad -eq 0) { Write-Host "DOCTOR-OK" -ForegroundColor Green; exit 0 }
  Write-Host "DOCTOR-FAIL ($bad problem(s))" -ForegroundColor Red
  exit 4
}

function Install-FromDir($srcDir) {
  $ver = (Get-Content (Join-Path $srcDir "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
  if (-not $ver) { Die "Source directory is missing package.json: $srcDir" }
  $srcSha = Get-Sha256 (Join-Path $srcDir "index.js")

  # 版本比对：已是最新版本时，只有 profile 也已经登记为 bundle 才跳过。
  $cur = ""
  $curPj = Join-Path $targets[0] "package.json"
  if (Test-Path $curPj) { try { $cur = (Get-Content $curPj -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {} }
  $registered = $false
  $profilePj = Join-Path $profileDir "package.json"
  if (Test-Path $profilePj) {
    try {
      $profileJson = Get-Content $profilePj -Raw -Encoding UTF8 | ConvertFrom-Json
      $registered = @($profileJson.dsh.profile.bundles) -contains $Plugin
    } catch {}
  }
  Step "Installing v$ver (current v$($cur -replace '^$','not installed'))"
  if ($cur -and -not $Force) {
    $older = $false
    try { $older = ([version]$ver -lt [version]$cur) } catch {}
    if ($older) { Die "Refusing to downgrade v$cur -> v$ver from $srcDir (pass -Force to override, or install from a newer checkout)" }
  }
  if ($cur -eq $ver -and $registered -and -not $Force) { Ok "Already on the latest v$ver and registered in the profile; skipping (add -Force to overwrite)"; return }

  # 备份
  if (-not $NoBackup -and -not $DryRun) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $bdir = Join-Path $backupRoot $stamp
    foreach ($t in $targets) {
      if (Test-Path $t) {
        $rel = if ($t -like "*\plugins\*") { "plugins" } elseif ($t -like "*\profiles\*") { "profile-node_modules" } else { "node_modules" }
        $dest = Join-Path $bdir (Join-Path $rel $Plugin)
        Copy-TreeVerified $t $dest
      }
    }
    if (Test-Path $bdir) { Ok "Backed up to plugin-backups\$stamp" }
  }

  if ($DryRun) { Ok "DRY-RUN: would write $($targets.Count) location(s); nothing written"; return }

  # 覆盖插件目录（逐文件复制并校验，避免递归拷贝漏文件）
  Copy-TreeVerified $srcDir $pluginDir
  $v = (Get-Content (Join-Path $pluginDir "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
  $s = Get-Sha256 (Join-Path $pluginDir "index.js")
  if ($v -ne $ver) { Die "Read-back failed: $pluginDir is v$v, expected v$ver" }
  if ($s -ne $srcSha) { Die "Read-back failed: index.js hash mismatch in $pluginDir" }
  Ok "Plugin directory verified (v$ver / index.js $($srcSha.Substring(0,12))...)"

  # 用官方 dsh plugin 命令写入 profile 依赖、dsh.profile.bundles、pnpm 锁文件和 node_modules
  Invoke-DshPluginAdd $pluginDir
  Ensure-ProfileBundle
  $profilePj = Join-Path $profileDir "package.json"
  $profileJson = Get-Content $profilePj -Raw -Encoding UTF8 | ConvertFrom-Json
  if (@($profileJson.dsh.profile.bundles) -notcontains $Plugin) {
    Die "After dsh plugin add, the profile's dsh.profile.bundles still lacks $Plugin"
  }
  $installedDir = Join-Path $profileDir "node_modules\$Plugin"
  if (-not (Test-Path (Join-Path $installedDir "package.json"))) {
    Die "After dsh plugin add, profile node_modules does not contain $Plugin"
  }
  # pnpm 在同版本号重装时可能报 "Already up to date" 而跳过刷新本地 file: 目录副本；
  # 核对关键文件哈希，不一致时直接从 $pluginDir 同步到 node_modules（若非符号链接）。
  $stale = $false
  foreach ($relCheck in @("index.js", "client.js", "lib\host-patch\core.js", "lib\host-patch\desktop.js", "prompts\N2.md", "spoof-engine\index.js", "knowledge\index.json", "specialists\roster.json")) {
    $srcF = Join-Path $pluginDir $relCheck
    $dstF = Join-Path $installedDir $relCheck
    if (-not (Test-Path $dstF) -or ((Get-Sha256 $srcF) -ne (Get-Sha256 $dstF))) {
      $stale = $true
      break
    }
  }
  if ($stale) {
    $item = Get-Item -LiteralPath $installedDir -Force
    if (-not $item.LinkType) {
      Warn "pnpm served a stale cached copy of the same version; syncing the latest plugin files into profile node_modules..."
      Copy-TreeVerified $pluginDir $installedDir
    }
  }
  if (-not (Test-Path (Join-Path $installedDir "lib\host-patch\core.js"))) {
    Die "Incomplete install: profile node_modules\$Plugin is missing lib\host-patch\core.js (check the files field in package.json)"
  }
  foreach ($relNeed in @("prompts\N2.md", "spoof-engine\index.js", "knowledge\index.json", "specialists\roster.json")) {
    if (-not (Test-Path (Join-Path $installedDir $relNeed))) {
      Die "Incomplete install: profile node_modules\$Plugin is missing $relNeed (check the files field in package.json)"
    }
  }
  if ((Get-Sha256 (Join-Path $pluginDir "index.js")) -ne (Get-Sha256 (Join-Path $installedDir "index.js")) -or
      (Get-Sha256 (Join-Path $pluginDir "client.js")) -ne (Get-Sha256 (Join-Path $installedDir "client.js"))) {
    Die "Verification failed: files in profile node_modules\$Plugin do not match the source hashes"
  }
  Ok "Profile registered: dsh.profile.bundles + node_modules (including lib/host-patch and prompts, hashes match) + pnpm lockfile"
  Sync-AgentsMd $pluginDir
  Write-Host ""
  Write-Host "INSTALL-OK v$ver (was v$($cur -replace '^$','none'))" -ForegroundColor Green
  Write-Host "Next: launch DeepSeek Harness -> start a new session -> choose an Armor Break Mode agent preset."
}

# ---- 3. 回滚 ----
if ($Restore) {
  $bdir = Join-Path $backupRoot $Restore
  if (-not (Test-Path $bdir)) { Die "Backup point not found: $bdir (run -ListBackups first)" }
  Step "Restoring $Restore"
  $map = @{
    "plugins"             = Join-Path $DshHome "plugins\$Plugin"
    "node_modules"        = Join-Path $DshHome "node_modules\$Plugin"
    "profile-node_modules" = Join-Path $profileDir "node_modules\$Plugin"
  }
  $restored = 0
  foreach ($k in $map.Keys) {
    $src = Join-Path $bdir (Join-Path $k $Plugin)
    if (-not (Test-Path $src)) { continue }
    $t = $map[$k]
    Copy-TreeVerified $src $t
    $v = (Get-Content (Join-Path $t "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version
    Ok "$k -> v$v"
    $restored++
  }
  if ($restored -eq 0) { Die "Backup point contains no files for this plugin: $bdir (unexpected layout; nothing changed)" }
  Write-Host "RESTORE-OK $Restore" -ForegroundColor Green
  exit 0
}

# ---- 4. 拿安装包：本地目录优先，其次 -LocalZip，最后远端自动拉取（支持 irm ... | iex 一键安装） ----
$srcDir = ""
if (-not $LocalZip) {
  $scriptPath = $MyInvocation.MyCommand.Path
  $repoRoot = if ($scriptPath) { Split-Path -Parent $scriptPath } else { (Get-Location).ProviderPath }
  if ($repoRoot -and (Test-Path (Join-Path $repoRoot "package.json"))) {
    try {
      $pjName = (Get-Content (Join-Path $repoRoot "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).name
      if ($pjName -eq $Plugin) {
        $srcDir = $repoRoot
        Step "Installing from the current directory: $repoRoot"
      }
    } catch {}
  }
}
if ($srcDir) {
  Install-FromDir $srcDir
  exit 0
}

# ---- 5. -LocalZip 离线包 / 远端 main.zip 一键拉取 ----
# Windows 用户名含空格时 $env:TEMP 可能是 8.3 短路径（如 C:\Users\KITA~1\...），
# PowerShell 7 下 Remove-Item -Recurse 对短路径容易报错；优先取完整长路径。
$tempBase = [System.IO.Path]::GetTempPath()
if (-not $tempBase) { $tempBase = $env:TEMP }
$tmp = Join-Path $tempBase ("genn-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
try {
  $zip = ""
  if ($LocalZip) {
    if (-not (Test-Path $LocalZip)) { Die "Zip file not found: $LocalZip" }
    $zip = (Resolve-Path $LocalZip).Path
    Step "Using local package $zip"
  } else {
    $repo = if ($env:GEN4_REPO) { $env:GEN4_REPO } else { "m245seed/dsh-infinite-gen-n" }
    $branch = if ($env:GEN4_BRANCH) { $env:GEN4_BRANCH } else { "en" }
    $url = "https://github.com/$repo/archive/refs/heads/$branch.zip"
    $zip = Join-Path $tmp "$Plugin-$branch.zip"
    Step "Downloading the latest English build from GitHub: $url"
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    Ok "Download complete"
  }
  Step "Extracting"
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $root = $null
  if (Test-Path (Join-Path $tmp "package.json")) {
    $root = Get-Item $tmp
  } else {
    $root = Get-ChildItem $tmp -Directory | Where-Object { Test-Path (Join-Path $_.FullName "package.json") } | Select-Object -First 1
  }
  if (-not $root) { Die "Unexpected zip layout: no directory containing package.json" }
  Install-FromDir $root.FullName
} finally {
  if ($tmp -and (Test-Path -LiteralPath $tmp)) {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
