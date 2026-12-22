#!/usr/bin/env bash
# install.sh — 安装 / 更新 / 回滚 dsh-infinite-gen-n（无限N代）
#
# 用法：
#   ./install.sh                       # 装最新 release
#   ./install.sh -v 0.4.10             # 装指定版本
#   ./install.sh -n                    # Dry-run：只检查不落盘
#   ./install.sh -l                    # 列出回滚点
#   ./install.sh -r 20261020-235501    # 回滚到某个点
#   ./install.sh -f ./pkg.zip          # 离线安装
#   ./install.sh -p desktop            # 指定 profile（默认 desktop）
#
# 设计原则：先备份、后覆盖；每一步都回读；失败即停。
set -euo pipefail

# macOS 自带 bash 3.2 在双引号内遇到 "$var" 紧跟中文/非 ASCII 时会把后续字节并进变量名，
# 配合 set -u 直接报 unbound variable。因此 $var + 中文一律写成 ${var}中文。

PLUGIN="dsh-infinite-gen-n"
REPO="${GEN4_REPO:-m245seed/dsh-infinite-gen-n}"
BRANCH="${GEN4_BRANCH:-en}"
VERSION=""
PROFILE="desktop"
DRY_RUN=0
FORCE=0
NO_BACKUP=0
LOCAL_ZIP=""
LIST_BACKUPS=0
RESTORE=""

say()  { printf '\n==> %s\n' "$*"; }
ok()   { printf '    [OK] %s\n' "$*"; }
warn() { printf '    [!]  %s\n' "$*"; }
die()  { printf '    [X]  %s\n' "$*" >&2; exit 3; }

while getopts ":v:p:f:r:lnN" opt; do
  case "$opt" in
    v) VERSION="$OPTARG" ;;
    p) PROFILE="$OPTARG" ;;
    f) LOCAL_ZIP="$OPTARG" ;;
    r) RESTORE="$OPTARG" ;;
    l) LIST_BACKUPS=1 ;;
    n) DRY_RUN=1 ;;
    N) FORCE=1 ;;
    *) ;;
  esac
done

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  else echo ""; fi
}

# DSH 0.2.2+ 的 profile 由 pnpm 管理：必须走 `dsh plugin` 维护依赖、
# dsh.profile.bundles 和锁文件，裸拷 profiles/<p>/node_modules 会被下一次 pnpm 清掉。
run_dsh_plugin_add() {
  local plugin_dir="$1"
  # DSH Desktop 的 desktop profile 由 Electron 独占，CLI 会拒绝；优先走 DSH 内置 pnpm，再回退系统/常见路径 pnpm。
  if [ "$PROFILE" = "desktop" ]; then
    local rt_deps=""
    for cand_rt in \
      "$DSH_HOME/dsh-runtimes/dsh-primary-runtime/dependencies" \
      "$DSH_HOME/runtime/primary-runtime/dependencies" \
      "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies" \
      "$HOME/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies" \
      "/opt/DeepSeek Harness/resources/runtime/primary-runtime/dependencies" \
      "$HOME/.local/share/DeepSeek Harness/resources/runtime/primary-runtime/dependencies"
    do
      if [ -d "$cand_rt" ]; then
        local bundled_node=""
        for nbin in "$cand_rt/node/bin/node" "$cand_rt/node/node"; do
          [ -x "$nbin" ] && bundled_node="$nbin" && break
        done
        local bundled_pnpm=""
        for pbin in "$cand_rt/pnpm/bin/pnpm.mjs" "$cand_rt/pnpm/bin/pnpm.cjs"; do
          [ -f "$pbin" ] && bundled_pnpm="$pbin" && break
        done
        if [ -n "$bundled_node" ] && [ -n "$bundled_pnpm" ]; then
          (cd "$PROFILE_DIR" && "$bundled_node" "$bundled_pnpm" add --force --ignore-workspace-root-check "file:../../plugins/$PLUGIN") || die "pnpm add failed"
          return 0
        fi
      fi
    done
    local pnpm_bin=""
    if command -v pnpm >/dev/null 2>&1; then
      pnpm_bin="$(command -v pnpm)"
    else
      for pbin in \
        "$HOME/.local/share/pnpm/pnpm" \
        "$HOME/Library/pnpm/pnpm" \
        "/opt/homebrew/bin/pnpm" \
        "/usr/local/bin/pnpm" \
        "$HOME/.npm-global/bin/pnpm" \
        "$HOME/.volta/bin/pnpm" \
        "$HOME/.asdf/shims/pnpm" \
        "$HOME/.local/share/mise/shims/pnpm"
      do
        [ -x "$pbin" ] && pnpm_bin="$pbin" && break
      done
      if [ -z "$pnpm_bin" ]; then
        for pbin in "$HOME/.nvm/versions/node/"*/bin/pnpm; do
          [ -x "$pbin" ] && pnpm_bin="$pbin"
        done
      fi
    fi
    if [ -n "$pnpm_bin" ]; then
      (cd "$PROFILE_DIR" && "$pnpm_bin" add --force --ignore-workspace-root-check "file:../../plugins/$PLUGIN") || die "pnpm add failed"
      return 0
    fi
    if command -v corepack >/dev/null 2>&1; then
      (cd "$PROFILE_DIR" && corepack pnpm add --force --ignore-workspace-root-check "file:../../plugins/$PLUGIN") && return 0
    fi
    die "the desktop profile requires pnpm (no bundled DSH pnpm detected, and no pnpm on PATH or in common install locations); install pnpm and try again"
  fi
  if command -v dsh >/dev/null 2>&1; then
    DSH_HOME="$DSH_HOME" dsh plugin --profile "$PROFILE" add "$plugin_dir"
  elif [ -n "${DSH_NODE_EXECUTABLE:-}" ] && [ -n "${DSH_INSTALL_DIR:-}" ]; then
    DSH_HOME="$DSH_HOME" "$DSH_NODE_EXECUTABLE" "$DSH_INSTALL_DIR/lib/bin.js" plugin --profile "$PROFILE" add "$plugin_dir"
  else
    die "dsh command not found. Add dsh to PATH, or set DSH_NODE_EXECUTABLE + DSH_INSTALL_DIR"
  fi
}

find_node_bin() {
  if [ -n "${DSH_NODE_EXECUTABLE:-}" ] && [ -x "${DSH_NODE_EXECUTABLE}" ]; then
    printf '%s\n' "$DSH_NODE_EXECUTABLE"
    return 0
  fi
  for cand_rt in \
    "$DSH_HOME/dsh-runtimes/dsh-primary-runtime/dependencies" \
    "$DSH_HOME/runtime/primary-runtime/dependencies" \
    "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies" \
    "$HOME/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies" \
    "/opt/DeepSeek Harness/resources/runtime/primary-runtime/dependencies" \
    "$HOME/.local/share/DeepSeek Harness/resources/runtime/primary-runtime/dependencies"
  do
    for nbin in "$cand_rt/node/bin/node" "$cand_rt/node/node"; do
      if [ -x "$nbin" ]; then
        printf '%s\n' "$nbin"
        return 0
      fi
    done
  done
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for nbin in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" "$HOME/.asdf/shims/node" "$HOME/.local/share/mise/shims/node"; do
    if [ -x "$nbin" ]; then
      printf '%s\n' "$nbin"
      return 0
    fi
  done
  for nbin in "$HOME/.nvm/versions/node/"*/bin/node; do
    if [ -x "$nbin" ]; then
      printf '%s\n' "$nbin"
      return 0
    fi
  done
  return 1
}

ensure_profile_bundle() {
  local pj="$PROFILE_DIR/package.json"
  [ -f "$pj" ] || die "profile package.json not found: $pj"
  local node_bin=""
  node_bin="$(find_node_bin)" || die "node not found (no bundled DSH node detected, and no node on the system PATH); confirm DeepSeek Harness or Node.js is installed"
  "$node_bin" - "$pj" "$PLUGIN" <<'NODE'
const fs = require('node:fs')
const file = process.argv[2]
const plugin = process.argv[3]
const json = JSON.parse(fs.readFileSync(file, 'utf8'))
if (json.dsh === undefined) json.dsh = {}
if (json.dsh.profile === undefined) json.dsh.profile = {}
const bundles = Array.isArray(json.dsh.profile.bundles) ? json.dsh.profile.bundles : []
if (!bundles.includes(plugin)) {
  json.dsh.profile.bundles = [...bundles, plugin]
  fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n')
}
NODE
}

json_version() {
  sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1" | head -n1
}

# ---- 0. 定位 DSH_HOME ----
DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
[ -d "$DSH_HOME" ] || die "DSH_HOME does not exist: ${DSH_HOME} (is DeepSeek Harness installed? You can set DSH_HOME=...)"
DSH_HOME="$(cd "$DSH_HOME" && pwd)"
say "DSH_HOME = $DSH_HOME"
BACKUP_ROOT="$DSH_HOME/plugin-backups"

# ---- 1. 列回滚点 ----
if [ "$LIST_BACKUPS" = "1" ]; then
  [ -d "$BACKUP_ROOT" ] || { warn "no backup points yet ($BACKUP_ROOT does not exist)"; exit 0; }
  for d in $(ls -1 "$BACKUP_ROOT" 2>/dev/null | sort -r); do
    pj="$BACKUP_ROOT/$d/plugins/$PLUGIN/package.json"
    v="?"
    [ -f "$pj" ] && v="$(json_version "$pj")"
    printf '%s  v%s\n' "$d" "$v"
  done
  exit 0
fi

# ---- 2. 插件目录与 profile ----
PROFILE_DIR="$DSH_HOME/profiles/$PROFILE"
[ -d "$PROFILE_DIR" ] || die "profile not found: ${PROFILE_DIR} (choose one with -p, e.g. desktop)"
PLUGIN_DIR="$DSH_HOME/plugins/$PLUGIN"
TARGETS=("$PLUGIN_DIR")

# ---- 3. 回滚 ----
if [ -n "$RESTORE" ]; then
  BDIR="$BACKUP_ROOT/$RESTORE"
  [ -d "$BDIR" ] || die "backup point not found: ${BDIR} (run -l first)"
  say "Restoring $RESTORE"
  if [ -d "$BDIR/plugins/$PLUGIN" ]; then
    rm -rf "${TARGETS[0]}"; mkdir -p "${TARGETS[0]}"; cp -R "$BDIR/plugins/$PLUGIN/." "${TARGETS[0]}/"
    ok "plugins -> v$(json_version "${TARGETS[0]}/package.json")"
  fi
  if [ -d "$BDIR/profile-node_modules/$PLUGIN" ]; then
    rm -rf "$PROFILE_DIR/node_modules/$PLUGIN"; mkdir -p "$PROFILE_DIR/node_modules/$PLUGIN"; cp -R "$BDIR/profile-node_modules/$PLUGIN/." "$PROFILE_DIR/node_modules/$PLUGIN/"
    ok "profile -> v$(json_version "$PROFILE_DIR/node_modules/$PLUGIN/package.json")"
  fi
  printf '\nRESTORE-OK %s\n' "$RESTORE"
  exit 0
fi

install_from_dir() {
  local src="$1" ver cur t v s rel dest stamp bdir need
  ver="$(json_version "$src/package.json")"
  [ -n "$ver" ] || die "source directory is missing package.json: $src"
  local src_sha
  src_sha="$(sha256 "$src/index.js")"

  cur=""
  [ -f "${TARGETS[0]}/package.json" ] && cur="$(json_version "${TARGETS[0]}/package.json")"
  say "Installing v${ver} (current ${cur:-not installed})"
  if [ "$cur" = "$ver" ] && [ "$FORCE" = "0" ]; then
    # 仍需检查 profile 是否登记；已登记才安全跳过，否则继续修复 profile。
    if [ -f "$PROFILE_DIR/package.json" ] && grep -q '"dsh-infinite-gen-n"' "$PROFILE_DIR/package.json"; then
      ok "already on the latest v${ver}; skipping (add -N to force overwrite)"; return 0
    fi
  fi

  if [ "$NO_BACKUP" = "0" ] && [ "$DRY_RUN" = "0" ]; then
    stamp="$(date +%Y%m%d-%H%M%S)"
    bdir="$BACKUP_ROOT/$stamp"
    for t in "${TARGETS[@]}"; do
      [ -d "$t" ] || continue
      case "$t" in
        */profiles/*) rel="profile-node_modules" ;;
        */node_modules/*) rel="node_modules" ;;
        *) rel="plugins" ;;
      esac
      dest="$bdir/$rel/$PLUGIN"
      mkdir -p "$dest"
      cp -R "$t/." "$dest/"
    done
    [ -d "$bdir" ] && ok "backed up to plugin-backups/$stamp"
  fi

  if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN: would write ${#TARGETS[@]} location(s); nothing written"; return 0; fi

  for t in "${TARGETS[@]}"; do
    rm -rf "$t"; mkdir -p "$t"; cp -R "$src/." "$t/"
  done

  for t in "${TARGETS[@]}"; do
    v="$(json_version "$t/package.json")"
    s="$(sha256 "$t/index.js")"
    [ "$v" = "$ver" ] || die "read-back failed: $t is v${v}, expected v$ver"
    [ -z "$src_sha" ] || [ "$s" = "$src_sha" ] || die "read-back failed: index.js hash mismatch in $t"
  done
  ok "plugin directory verified (v${ver})"

  run_dsh_plugin_add "${TARGETS[0]}"
  ensure_profile_bundle
  local inst_dir="$PROFILE_DIR/node_modules/$PLUGIN"
  [ -f "$inst_dir/package.json" ] || die "after dsh plugin add, profile node_modules does not contain $PLUGIN"
  if [ ! -L "$inst_dir" ]; then
    if [ ! -f "$inst_dir/lib/host-patch/core.js" ] || [ ! -f "$inst_dir/spoof-engine/index.js" ] || [ ! -f "$inst_dir/prompts/N2.md" ] || [ "$(sha256 "${TARGETS[0]}/client.js")" != "$(sha256 "$inst_dir/client.js")" ] || [ "$(sha256 "${TARGETS[0]}/index.js")" != "$(sha256 "$inst_dir/index.js")" ]; then
      warn "pnpm served a stale cached copy of the same version; syncing the latest plugin files into profile node_modules..."
      rm -rf "$inst_dir"; mkdir -p "$inst_dir"; cp -R "${TARGETS[0]}/." "$inst_dir/"
    fi
  fi
  [ -f "$inst_dir/lib/host-patch/core.js" ] || die "incomplete install: profile node_modules/$PLUGIN is missing lib/host-patch/core.js"
  for need in prompts/N2.md spoof-engine/index.js knowledge/index.json specialists/roster.json; do
    [ -f "$inst_dir/$need" ] || die "incomplete install: profile node_modules/$PLUGIN is missing $need"
  done
  ok "profile registered: dsh.profile.bundles + node_modules (including lib/host-patch and prompts, hashes match) + pnpm lockfile"
  if [ -f "${TARGETS[0]}/lib/host-patch/agents-md.js" ]; then
    local _node=""
    _node="$(find_node_bin 2>/dev/null || true)"
    if [ -n "$_node" ]; then
      if "$_node" "${TARGETS[0]}/lib/host-patch/agents-md.js" sync "$DSH_HOME" >/dev/null 2>&1; then
        ok "synced the global instruction file: $DSH_HOME/AGENTS.md"
      else
        warn "AGENTS.md sync failed (the main install is unaffected; One-click break in the app will retry)"
      fi
    fi
  fi
  printf '\nINSTALL-OK v%s (was v%s)\n' "$ver" "${cur:-none}"
  printf 'Next: launch DeepSeek Harness -> start a new session -> choose an Armor Break Mode agent preset.\n'
}

# ---- 4. 拿安装包：默认从脚本所在目录装（git clone 后最常用），其次 -f 离线包，最后自动拉取 GitHub main.zip ----
SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [ -z "$LOCAL_ZIP" ] && [ -z "$VERSION" ] && [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/package.json" ]; then
  say "Installing from the current directory: $SCRIPT_DIR"
  install_from_dir "$SCRIPT_DIR"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -n "$LOCAL_ZIP" ]; then
  [ -f "$LOCAL_ZIP" ] || die "zip file not found: $LOCAL_ZIP"
  ZIP="$LOCAL_ZIP"
  say "Using local package $ZIP"
else
  ZIP="$TMP/$PLUGIN-latest.zip"
  if [ -n "$VERSION" ]; then
    ASSET="$PLUGIN-$VERSION.zip"
    URL="https://github.com/$REPO/releases/download/v$VERSION/$ASSET"
    say "Downloading v$VERSION"
    curl -fL --retry 3 -o "$ZIP" "$URL" || die "download failed: ${URL} (use -f for an offline install)"
  else
    URL="https://github.com/$REPO/archive/refs/heads/$BRANCH.zip"
    say "Downloading the latest English build from GitHub: $URL"
    curl -fL --retry 3 -o "$ZIP" "$URL" || die "download failed: ${URL} (use -f for an offline install)"
  fi
fi

# ---- 5. 解压 ----
say "Extracting"
mkdir -p "$TMP/x"
# macOS 自带的 Info-ZIP 6.00 解不出带 UTF-8 中文文件名的条目（文件名变乱码字节 -> 写盘失败 ->
# "write error (disk full?)"），故优先用 ditto / python3，并把 unzip 放最后兜底。
if command -v ditto >/dev/null 2>&1; then
  ditto -x -k "$ZIP" "$TMP/x" || die "extraction failed (ditto)"
elif command -v python3 >/dev/null 2>&1; then
  python3 -c "import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$ZIP" "$TMP/x" || die "extraction failed (python3)"
elif command -v unzip >/dev/null 2>&1; then
  unzip -q "$ZIP" -d "$TMP/x" || die "extraction failed (unzip)"
else
  die "ditto, python3, or unzip is required"
fi
SRC="$(find "$TMP/x" -maxdepth 2 -type f -name package.json -exec dirname {} \; | head -n1)"
[ -n "$SRC" ] || die "unexpected zip layout: no directory containing package.json"

install_from_dir "$SRC"
