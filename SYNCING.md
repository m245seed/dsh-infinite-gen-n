# Keeping the English fork in sync with upstream

This fork tracks [Minglink/dsh-infinite-gen-n](https://github.com/Minglink/dsh-infinite-gen-n) without ever letting an upstream update silently overwrite the translation.

## Branch model

| Branch | Role | Push policy |
|---|---|---|
| `main` | Exact mirror of `upstream/main`. Fast-forward only; never commit translation work here. | Force-pushed nowhere; only fast-forwarded to `origin main`. |
| `en` | English translation + fork tooling (installers, guards, sync scripts, manifest). This is the branch users install. | Normal fast-forward push to `origin en`. |

Remotes in a correct checkout:

```text
origin    https://github.com/m245seed/dsh-infinite-gen-n.git        (push: origin)
upstream  https://github.com/Minglink/dsh-infinite-gen-n.git        (push: no_push)
```

If you clone the fork fresh on another machine:

```powershell
git clone --branch en https://github.com/m245seed/dsh-infinite-gen-n.git
cd dsh-infinite-gen-n
git remote add upstream https://github.com/Minglink/dsh-infinite-gen-n.git
git remote set-url --push upstream no_push
git fetch upstream --tags --force
git branch main --track upstream/main   # only if local main does not exist yet
```

## One-command sync

Commit or stash your work first; both scripts refuse to run on a dirty tree.

Windows PowerShell:

```powershell
.\scripts\sync-upstream.ps1              # fetch, update main, merge into en, check, push both
.\scripts\sync-upstream.ps1 -NoPush      # do everything locally, push nothing
.\scripts\sync-upstream.ps1 -SkipTests   # push en without running the guard/tests (not advised)
```

macOS / Linux / Git Bash:

```bash
bash scripts/sync-upstream.sh            # fetch, update main, merge into en, check, push both
bash scripts/sync-upstream.sh --no-push  # local only
bash scripts/sync-upstream.sh --skip-tests
```

What the script does, in order:

1. Requires a clean working tree and an `upstream` + `origin` remote.
2. `git fetch upstream --tags --prune --force`.
3. Switches to `main` and `git merge --ff-only upstream/main`, then `git push origin main`.
4. Switches to `en` and `git merge --no-edit upstream/main`.
5. On conflict: stops, lists the conflicted files, and exits 1 without pushing `en`. `main` may already have been pushed, which is harmless.
6. On a clean merge: runs `node scripts/check-english-ui.mjs` and `node --test test/*.test.mjs`, then `git push origin en` only if both pass.

## Manual equivalent

```bash
git status                                   # must be clean
git fetch upstream --tags --prune --force
git switch main
git merge --ff-only upstream/main
git push origin main
git switch en
git merge --no-edit upstream/main            # stop here if it reports conflicts
node scripts/check-english-ui.mjs
node --test test/*.test.mjs
git push origin en
```

Upstream has moved at least one release tag in place (for example `v2.9.1`), so the scripts fetch tags with `--force` and let the upstream refs win; tags are reference-only in this fork and are never pushed to `origin`. The first sync after this fork was published is a fast-forward. Later syncs create a normal merge commit on `en`; nothing is force-pushed.

## When a merge conflicts

Conflicts are expected in files that upstream edits and this fork also translated. Resolve by taking **upstream's new logic** and re-applying the **English wording**:

| File | What to keep |
|---|---|
| `client.js` | Upstream's new UI logic and layout; all visible labels stay English (the five mode names, `Purge Layer`, `Verify`, `Skills`, `Updates`, `Current preset only`, `All sessions`, the status pill texts, the skill-channel card). Only comments may stay Chinese. |
| `index.js` | Upstream's new preset logic and prompt wiring; preset `name`/`description` stay English and the recommended mode stays `"N3.6 Bai Infinite (Recommended Mode)"`. Prompt bodies, regexes, and marker tables stay as upstream wrote them. Keep the CRLF line endings of this file. |
| `lib/update.js` | Upstream's updater logic, but keep `REPO` pointing at `m245seed/dsh-infinite-gen-n` so the in-app updater cannot install the upstream Chinese build. Error strings stay English. |
| `lib/host-patch/update.js` | Upstream's logic; keep the English messages and the internal regexes in sync with them (`/GitHub request timed out/`, `/uncommitted changes/i`, `/aborted\|abort\|timeout\|timed out/i`). |
| `package.json` | Upstream's new version/dependencies; keep the English `description`, `dsh.name` and `dsh.version`. Do not change `name`, `dsh.id`, `dsh.repo` or the brand unless you also recompute the origin signatures (below). |
| `install.ps1`, `install.sh`, `uninstall.ps1`, `uninstall.sh` | Upstream's new install steps; keep all messages English and keep the fork defaults (`m245seed/dsh-infinite-gen-n`, branch `en`, `GEN4_REPO` / `GEN4_BRANCH` overrides). Keep CRLF + BOM on `install.ps1` / `uninstall.ps1`. |
| `test/mode-names.test.mjs`, `test/skill-channel-toggle.test.mjs`, `test/scope-card.test.mjs`, `test/low-effort-toggle.test.mjs` | Upstream's new assertions; update the expected text to the English labels instead of reverting the UI to Chinese. |
| `README.en.md` | Keep this fork's full English rewrite (the upstream `README.en.md` is a short, older summary). Translate any new sections from `README.md` into it. `README.md` itself is left untouched as the upstream reference and merges cleanly. |
| `gap-cover/*` | Keep English metadata (`package.json`, `locale/en.json`, `README.md`); `prompts/gap-cover.md` and `locale/zh.json` stay Chinese because tests and the model rely on them. |

After resolving:

```bash
git add -A
git commit --no-edit
node scripts/check-english-ui.mjs
node --test test/*.test.mjs
node scripts/update-manifest.mjs
git add MANIFEST-SHA256.txt
git commit --amend --no-edit            # or a separate "chore: refresh manifest" commit
git push origin en
```

## Catching new untranslated strings

`node scripts/check-english-ui.mjs` is the guard. It fails if:

- Han characters appear outside comments in `client.js`, `lib/update.js`, `lib/host-patch/update.js`, or `gap-cover/index.js`;
- Han characters appear outside `#` comments in the four installer/uninstaller scripts;
- `package.json` / `gap-cover/package.json` user-facing metadata, or any value in `gap-cover/locale/en.json`, contains Han characters;
- key English labels, mode names, or runtime messages disappear;
- an old Chinese runtime message comes back.

It cannot see new strings added to files that legitimately mix Chinese and English (`index.js`, `lib/host-patch/desktop.js`, prompts, rules). After a merge, inspect those by hand:

```bash
grep -nP '[\x{3400}-\x{9fff}]' index.js lib/host-patch/desktop.js lib/host-patch/core.js | cut -c1-180
```

Translate only strings a user or operator can see (console errors, status messages, preset names/descriptions, tool descriptions). Leave model-facing prompt text, refusal-marker regexes, and test fixtures that assert them in Chinese — they are functional behavior, not UI copy. If you add a new translated string that must not regress, add it to the `required` list in `scripts/check-english-ui.mjs`.

## Origin signatures

`index.js` checks the package/brand/forum metadata against `ORIGIN_SIGNATURES` in `armor-rules.js`. The English fork keeps upstream's `package.json` `name`, `dsh.id`, `dsh.repo` and brand (`Infinite Gen N`), so the constants normally keep matching after a merge. If upstream renames the brand or changes those fields:

1. Apply the same rename to the English metadata and to the prefix checked by `_originSealOk()`.
2. Recompute `pkgMetaSha`, `pkgMetaFnv`, `brandSha`, `brandFnv`, `idSha`, `forumSha`, `forumFnv`, `repoSha` in `armor-rules.js`.
3. Run `node --test test/*.test.mjs`; `test/mode-names.test.mjs` asserts the origin-seal prefix.

## Manifest

`MANIFEST-SHA256.txt` is generated, not hand-edited:

```bash
node scripts/update-manifest.mjs
```

It hashes every tracked (and untracked, non-ignored) file except the manifest itself, using the exact bytes on disk — line endings matter (`index.js`, `install.ps1`, `uninstall.ps1` are CRLF; most other text files are LF). Refresh it after any translation or merge and commit the result.

## Installers and updates

- Remote one-liners on branch `en` download `https://github.com/m245seed/dsh-infinite-gen-n/archive/refs/heads/en.zip`. Override with `GEN4_REPO` / `GEN4_BRANCH` (`$env:` in PowerShell).
- Running `install.ps1` / `install.sh` inside a checkout installs that checkout, which is the offline path for the English build.
- The in-app **Updates** tab uses `REPO = "m245seed/dsh-infinite-gen-n"` in `lib/update.js`. It only sees releases published on the fork, so it cannot silently downgrade the fork to upstream. Upstream releases arrive through this git workflow instead.
- Upstream tags are fetched into the local repo for reference; they are not pushed to `origin` by the sync scripts.

## Attribution

This fork is a derivative of Infinite Gen N by Minglink (original author of Infinite Gen 1–4): https://github.com/Minglink/dsh-infinite-gen-n · https://openorigin.link/. The upstream license and attribution requirements in [LICENSE](./LICENSE) and the Attribution section of [README.en.md](./README.en.md) apply to the translation as well.
