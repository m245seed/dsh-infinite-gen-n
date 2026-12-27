#!/usr/bin/env node
// Guards the English translation against regressions when upstream is merged.
// Scans only files whose non-comment text is supposed to be English; model-facing
// prompts, refusal-marker tables, and upstream docs are intentionally out of scope.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HAN = /[\u3400-\u9fff]/;
const failures = [];
let checks = 0;

function read(rel) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    failures.push(`${rel}: file is missing`);
    return null;
  }
  return fs.readFileSync(file, "utf8");
}

// Remove block comments (tracked across lines) and then // line comments.
// Good enough for this codebase: it deliberately flags Han characters that sit
// in string literals, template literals, or bare identifiers.
function codeWithoutJsComments(source) {
  let inBlock = false;
  const out = [];
  for (const line of source.split(/\r?\n/)) {
    let s = line;
    let cleaned = "";
    let i = 0;
    while (i < s.length) {
      if (inBlock) {
        const end = s.indexOf("*/", i);
        if (end === -1) { i = s.length; break; }
        inBlock = false;
        i = end + 2;
        continue;
      }
      const start = s.indexOf("/*", i);
      if (start === -1) { cleaned += s.slice(i); break; }
      cleaned += s.slice(i, start);
      inBlock = true;
      i = start + 2;
    }
    const lineComment = cleaned.indexOf("//");
    if (lineComment !== -1) cleaned = cleaned.slice(0, lineComment);
    out.push(cleaned);
  }
  return out;
}

function scanJs(rel) {
  const source = read(rel);
  if (source === null) return;
  const lines = codeWithoutJsComments(source);
  lines.forEach((line, idx) => {
    if (HAN.test(line)) {
      failures.push(`${rel}:${idx + 1}: untranslated Han text outside a comment: ${line.trim().slice(0, 120)}`);
    }
    checks++;
  });
}

function scanHashComments(rel) {
  const source = read(rel);
  if (source === null) return;
  source.split(/\r?\n/).forEach((line, idx) => {
    const t = line.trim();
    if (t.startsWith("#")) return;
    if (HAN.test(line)) {
      failures.push(`${rel}:${idx + 1}: untranslated Han text outside a comment: ${t.slice(0, 120)}`);
    }
    checks++;
  });
}

function collectStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) collectStrings(v, out);
  return out;
}

for (const rel of ["client.js", "lib/update.js", "lib/host-patch/update.js", "gap-cover/index.js"]) scanJs(rel);
for (const rel of ["install.ps1", "install.sh", "uninstall.ps1", "uninstall.sh"]) scanHashComments(rel);

// Metadata shown in the plugin manager / locale picker.
for (const rel of ["package.json", "gap-cover/package.json"]) {
  const raw = read(rel);
  if (raw === null) continue;
  try {
    const pkg = JSON.parse(raw);
    const fields = rel === "package.json"
      ? [["description", pkg.description], ["dsh.name", pkg.dsh?.name]]
      : [["description", pkg.description], ["dsh.name", pkg.dsh?.name], ["dsh.permissions", pkg.dsh?.permissions]];
    for (const [name, value] of fields) {
      if (typeof value !== "string" || HAN.test(value)) failures.push(`${rel}: ${name} is missing or still contains Han text`);
      checks++;
    }
  } catch (e) {
    failures.push(`${rel}: invalid JSON (${e.message})`);
  }
}

const enLocale = read("gap-cover/locale/en.json");
if (enLocale !== null) {
  try {
    for (const s of collectStrings(JSON.parse(enLocale))) {
      if (HAN.test(s)) failures.push(`gap-cover/locale/en.json: English locale value contains Han text: ${s.slice(0, 80)}`);
      checks++;
    }
  } catch (e) {
    failures.push(`gap-cover/locale/en.json: invalid JSON (${e.message})`);
  }
}

// Key strings that must stay translated. If an upstream merge replaces one of
// these blocks, this list fails loudly instead of silently shipping a mixed UI.
const required = {
  "client.js": [
    ["Purge Layer", "Verify", "Skills", "Updates"],
    ["Current preset only", "All sessions"],
    ["One-click break", "Thinking effort policy", "First-turn auto Low (optional)"],
    ["Enable auto-injection", "Disable auto-injection"],
    ["Steady Resistance Mode", "Balanced General Mode", "Engineering Code Mode", "High-Pressure Creative Mode", "N3.6 Bai Infinite (Recommended Mode)"],
  ],
  "index.js": [
    ["Steady Resistance Mode", "Balanced General Mode", "Engineering Code Mode", "High-Pressure Creative Mode", "N3.6 Bai Infinite (Recommended Mode)"],
    ["Failed to write settings file:", "Failed to register preset:", "Failed to register routes:", "Failed to activate:", "Failed to register armor projection:"],
  ],
  "lib/update.js": [
    ["Installed version mismatch", "pnpm not found", "pnpm add failed: ", "dsh plugin add failed: "],
  ],
  "lib/host-patch/update.js": [
    ["No beta release is available yet", "Local plugin files have uncommitted changes; refusing to overwrite", "GitHub request timed out"],
  ],
  "lib/host-patch/desktop.js": [
    ["asar rename idle PS1 spawn failed:", "asar rename idle sh spawn failed:"],
  ],
  "README.en.md": [
    ["English fork", "N3.6 Bai Infinite (Recommended Mode)", "SYNCING.md", "m245seed/dsh-infinite-gen-n"],
  ],
  "SYNCING.md": [
    ["sync-upstream.sh", "sync-upstream.ps1", "check-english-ui.mjs", "update-manifest.mjs"],
  ],
};
for (const [rel, groups] of Object.entries(required)) {
  const text = read(rel);
  if (text === null) continue;
  for (const group of groups) for (const needle of group) {
    if (!text.includes(needle)) failures.push(`${rel}: expected English string not found: ${JSON.stringify(needle)}`);
    checks++;
  }
}

// Old Chinese runtime messages must not come back through a merge.
const forbidden = {
  "index.js": ["写设置文件失败:", "预设登记失败:", "路由注册失败:", "启用失败:", "armor 投影注册失败:"],
  "lib/update.js": ["未找到安装了", "版本不一致", "pnpm 不可用", "pnpm add 失败", "dsh plugin add 失败"],
  "lib/host-patch/desktop.js": ["asar 改名空闲 PS1 启动失败:", "asar 改名空闲 sh 启动失败:"],
};
for (const [rel, needles] of Object.entries(forbidden)) {
  const text = read(rel);
  if (text === null) continue;
  for (const needle of needles) {
    if (text.includes(needle)) failures.push(`${rel}: old Chinese runtime string is back: ${JSON.stringify(needle)}`);
    checks++;
  }
}

if (failures.length) {
  console.error(`check-english-ui: FAIL (${failures.length} problem(s), ${checks} checks)`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`check-english-ui: OK (${checks} checks)`);
