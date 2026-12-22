#!/usr/bin/env node
// Regenerates MANIFEST-SHA256.txt for every tracked file (plus untracked,
// non-ignored files) except the manifest itself. Uses the bytes on disk, so
// line endings (LF/CRLF) are part of each hash, matching how the files ship.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST = "MANIFEST-SHA256.txt";
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const files = [...new Set(listed.split("\0").filter(Boolean))]
  .filter((rel) => rel !== MANIFEST)
  .filter((rel) => fs.statSync(path.join(root, rel)).isFile())
  .sort();

const lines = [
  `# dsh-infinite-gen-n v${pkg.version}-en - per-file SHA256 manifest`,
  "# format: <sha256>  <size-bytes>  <relative-path>",
];
let totalBytes = 0;
for (const rel of files) {
  const bytes = fs.readFileSync(path.join(root, rel));
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  totalBytes += bytes.length;
  lines.push(`${digest}  ${bytes.length}  ${rel}`);
}
fs.writeFileSync(path.join(root, MANIFEST), lines.join("\n") + "\n");
console.log(`update-manifest: wrote ${files.length} entries (${totalBytes} bytes) to ${MANIFEST}`);
