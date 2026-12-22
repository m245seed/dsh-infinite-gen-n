#!/usr/bin/env bash
# uninstall.sh — 卸载 dsh-infinite-gen-n（无限N代）
#
# 做三件事：删三处插件目录 → 摘掉 profile 依赖条目 → 提示重启。
# 不碰：sessions/、credentials、plugin-backups/、其他插件。
#
# 用法：
#   ./uninstall.sh
#   ./uninstall.sh -p desktop -n      # dry-run
#   ./uninstall.sh -P                 # 连 plugin-backups 一起清掉（不可恢复）
set -euo pipefail

# macOS 自带 bash 3.2 在双引号内遇到 "$var" 紧跟中文/非 ASCII 时会把后续字节并进变量名，
# 配合 set -u 直接报 unbound variable。因此 $var + 中文一律写成 ${var}中文。

PLUGIN="dsh-infinite-gen-n"
PROFILE="desktop"
DRY_RUN=0
PURGE_BACKUPS=0

say()  { printf '\n==> %s\n' "$*"; }
ok()   { printf '    [OK] %s\n' "$*"; }
warn() { printf '    [!]  %s\n' "$*"; }

while getopts ":p:nP" opt; do
  case "$opt" in
    p) PROFILE="$OPTARG" ;;
    n) DRY_RUN=1 ;;
    P) PURGE_BACKUPS=1 ;;
    *) ;;
  esac
done

DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
[ -d "$DSH_HOME" ] || { printf '[X] DSH_HOME does not exist: %s\n' "$DSH_HOME" >&2; exit 3; }
DSH_HOME="$(cd "$DSH_HOME" && pwd)"
say "DSH_HOME = $DSH_HOME"

PROFILE_DIR="$DSH_HOME/profiles/$PROFILE"
PJ="$PROFILE_DIR/package.json"

say "Removing profile dependency entries and pnpm lockfile entries"
if [ "$DRY_RUN" = "0" ] && [ -f "$PJ" ]; then
  if [ "$PROFILE" = "desktop" ]; then
    rt_deps="$DSH_HOME/dsh-runtimes/dsh-primary-runtime/dependencies"
    bundled_node="$rt_deps/node/bin/node"
    bundled_pnpm=""
    [ -f "$rt_deps/pnpm/bin/pnpm.mjs" ] && bundled_pnpm="$rt_deps/pnpm/bin/pnpm.mjs"
    [ -z "$bundled_pnpm" ] && [ -f "$rt_deps/pnpm/bin/pnpm.cjs" ] && bundled_pnpm="$rt_deps/pnpm/bin/pnpm.cjs"
    if [ -x "$bundled_node" ] && [ -n "$bundled_pnpm" ]; then
      (cd "$PROFILE_DIR" && "$bundled_node" "$bundled_pnpm" remove "$PLUGIN" >/dev/null 2>&1) && ok "Removed $PLUGIN via pnpm remove" || true
    elif command -v pnpm >/dev/null 2>&1; then
      (cd "$PROFILE_DIR" && pnpm remove "$PLUGIN" >/dev/null 2>&1) && ok "Removed $PLUGIN via pnpm remove" || true
    fi
  elif command -v dsh >/dev/null 2>&1; then
    DSH_HOME="$DSH_HOME" dsh plugin --profile "$PROFILE" remove "$PLUGIN" >/dev/null 2>&1 && ok "Removed $PLUGIN via dsh plugin remove" || true
  fi
fi

if [ -f "$PJ" ]; then
  if grep -q "\"$PLUGIN\"" "$PJ"; then
    if [ "$DRY_RUN" = "1" ]; then
      ok "DRY-RUN: would remove $PLUGIN from package.json"
    else
      cp "$PJ" "$PJ.bak-$(date +%Y%m%d-%H%M%S)"
      node_bin="${DSH_NODE_EXECUTABLE:-$(command -v node || true)}"
      if [ -n "$node_bin" ]; then
        "$node_bin" - "$PJ" "$PLUGIN" <<'NODE'
const fs = require('node:fs');
const file = process.argv[2];
const plugin = process.argv[3];
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const sec of ['dependencies', 'devDependencies', 'peerDependencies']) {
  if (json[sec] && Object.prototype.hasOwnProperty.call(json[sec], plugin)) delete json[sec][plugin];
}
if (json.dsh?.profile?.bundles && Array.isArray(json.dsh.profile.bundles)) {
  json.dsh.profile.bundles = json.dsh.profile.bundles.filter((x) => x !== plugin);
}
fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
NODE
        ok "Removed ${PLUGIN} from package.json (backup saved as .bak)"
      elif command -v python3 >/dev/null 2>&1; then
        python3 - "$PJ" "$PLUGIN" <<'PY'
import json, sys
p, plugin = sys.argv[1], sys.argv[2]
with open(p, 'r', encoding='utf-8') as f:
    data = json.load(f)
for sec in ('dependencies', 'devDependencies', 'peerDependencies'):
    if isinstance(data.get(sec), dict):
        data[sec].pop(plugin, None)
bundles = data.get('dsh', {}).get('profile', {}).get('bundles')
if isinstance(bundles, list):
    data['dsh']['profile']['bundles'] = [x for x in bundles if x != plugin]
with open(p, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')
PY
        ok "Removed ${PLUGIN} from package.json (backup saved as .bak)"
      else
        warn "node/python3 not found; skipping the direct package.json rewrite to avoid corrupting its JSON"
      fi
    fi
  else
    ok "No $PLUGIN entries remain in package.json"
  fi
else
  warn "Profile package.json not found: $PJ"
fi

TARGETS=(
  "$DSH_HOME/plugins/$PLUGIN"
  "$DSH_HOME/node_modules/$PLUGIN"
  "$DSH_HOME/profiles/$PROFILE/node_modules/$PLUGIN"
)

if [ -f "$DSH_HOME/plugins/$PLUGIN/lib/host-patch/agents-md.js" ]; then
  if [ "$DRY_RUN" = "1" ]; then
    ok "DRY-RUN: would remove the managed block from $DSH_HOME/AGENTS.md"
  elif command -v node >/dev/null 2>&1; then
    if node "$DSH_HOME/plugins/$PLUGIN/lib/host-patch/agents-md.js" remove "$DSH_HOME" >/dev/null 2>&1; then
      ok "Removed the managed block from $DSH_HOME/AGENTS.md"
    fi
  fi
fi

say "Removing installation directories"
for t in "${TARGETS[@]}"; do
  if [ -e "$t" ]; then
    if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN: would delete $t"
    else rm -rf "$t"; ok "Deleted $t"; fi
  else
    ok "Cleaned or already absent: $t"
  fi
done

if [ "$PURGE_BACKUPS" = "1" ] && [ -d "$DSH_HOME/plugin-backups" ]; then
  if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN: would delete plugin-backups"
  else rm -rf "$DSH_HOME/plugin-backups"; ok "Deleted plugin-backups"; fi
fi

printf '\n'
if [ "$DRY_RUN" = "1" ]; then
  printf 'DRY-RUN complete; no files were changed.\n'
else
  printf 'UNINSTALL-OK: uninstalled %s (restart DeepSeek Harness to finish)\n' "$PLUGIN"
fi
