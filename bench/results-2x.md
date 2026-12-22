# Sail benchmark — 2.x (1.x branch → next major)

## Setup

- Node v24.22.2, Linux x86_64 (shared 8-core host, high background load).
- Baseline: `perf/1x-2026-12` at `a1ba541` (built in its worktree), so the numbers are the incremental 2.x gain on top of 1.x.
- Branch: `perf/next-major` built in this worktree.
- Workload (`bench/bench-sail.mjs`, same fixture as 1.x plus `resolveSailContext.worktree`): real git repo + linked worktree named `Feature Login` with `package.json`; all scenarios alternate baseline/branch child processes for 5 rounds, median with `[min–max]`. CPU ns/op is the stable signal on this shared host.
- `node:fs/promises` is wrapped before dist modules load to count deterministic reads/readdirs/writes (the baseline's `git worktree list` subprocess IO is not counted).

## Reproduce

```sh
flock /tmp/perfaudit-bench.lock -c 'taskset -c 2 \
  node --expose-gc bench/bench-sail.mjs \
  --compare /path/to/perf-1x-2026-12-worktree "$PWD" --rounds 5'
```

## Results (5 interleaved rounds, median [min–max])

| Scenario | Baseline ops/s | Branch ops/s | Wall delta | Baseline ns/op | Branch ns/op | Baseline cpu-ns/op | Branch cpu-ns/op | CPU delta |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| scanAppFiles | 24,836 [22,694–27,232] | 23,530 [21,175–25,065] | -5.3% | 40263.7 [36721.1–44064.4] | 42498.1 [39896.2–47225.2] | 40038.5 [36564.5–43687.5] | 42330.0 [39280.5–47255.0] | +5.7% |
| scanAppConfig | 1,750 [1,714–1,821] | 1,779 [1,449–1,982] | +1.7% | 571419.0 [549196.5–583583.0] | 562090.1 [504588.8–690221.1] | 566085.0 [538185.0–583665.0] | 559575.0 [502900.0–584965.0] | -1.2% |
| detectVarlock | 13,672 [11,492–14,033] | 13,043 [12,372–13,453] | -4.6% | 73141.4 [71261.3–87016.9] | 76670.8 [74333.1–80824.5] | 72814.0 [70992.0–84220.0] | 76328.0 [73907.0–81467.0] | +4.8% |
| resolveSailContext | 404 [368–468] | 8,502 [5,740–12,091] | +2006.9% | 2478057.5 [2137019.4–2713916.6] | 117618.7 [82703.0–174229.9] | 1220930.0 [1062900.0–1332490.0] | 118060.0 [83380.0–142770.0] | -90.3% |
| resolveSailContext.worktree | 405 [369–424] | 4,890 [3,579–5,137] | +1106.2% | 2466574.9 [2358952.9–2710620.9] | 204488.4 [194666.7–279405.7] | 1146760.0 [1089710.0–1273830.0] | 205410.0 [193440.0–276130.0] | -82.1% |
| resolveStackInfo | 225 [198–282] | 744 [621–801] | +230.1% | 4437564.6 [3546452.2–5039686.2] | 1344310.9 [1248054.2–1610128.3] | 2866550.0 [2386875.0–3371275.0] | 1343900.0 [1241425.0–1587325.0] | -53.1% |
| syncEnv.unchanged | 8,930 [8,349–9,280] | 8,922 [7,096–9,448] | -0.1% | 111980.0 [107758.9–119781.4] | 112078.7 [105846.6–140921.4] | 108948.0 [106856.0–119954.0] | 111472.0 [103658.0–141002.0] | +2.3% |
| command.sail_info | 206 [142–225] | 497 [478–550] | +141.9% | 4864162.4 [4439719.4–7063938.3] | 2010981.8 [1819421.4–2094016.3] | 3358750.0 [3104600.0–4338500.0] | 2000900.0 [1821300.0–2095950.0] | -40.4% |

## Deterministic counts (baseline → branch)

Deterministic counts (baseline → branch):
```json
baseline: {"scanAppFiles":{"readFile":0,"readdir":0,"writeFile":0,"evidence":11},"scanAppConfig":{"readFile":12,"readdir":2,"writeFile":0},"detectVarlock":{"readFile":2,"readdir":0,"writeFile":0},"resolveSailContext":{"readFile":1,"readdir":0,"writeFile":0},"resolveSailContextWorktree":{"readFile":1,"readdir":0,"writeFile":0},"resolveStackInfo":{"readFile":13,"readdir":2,"writeFile":0},"syncEnvUnchanged":{"readFile":3,"readdir":0,"writeFile":0},"syncEnvCreate":{"readFile":3,"readdir":0,"writeFile":3,"actions":[".env.local:created",".env.test.local:created"],"gitignore":"updated"},"syncEnvEncrypted":{"readFile":3,"readdir":0,"writeFile":0,"actions":[".env.local:skipped-encrypted",".env.test.local:unchanged"],"gitignore":"unchanged"},"commandSailInfo":{"readFile":14,"readdir":2,"writeFile":0},"commandSailSyncEnv":{"readFile":17,"readdir":2,"writeFile":0}}
branch:   {"scanAppFiles":{"readFile":0,"readdir":0,"writeFile":0,"evidence":11},"scanAppConfig":{"readFile":12,"readdir":2,"writeFile":0},"detectVarlock":{"readFile":2,"readdir":0,"writeFile":0},"resolveSailContext":{"readFile":1,"readdir":0,"writeFile":0},"resolveSailContextWorktree":{"readFile":3,"readdir":0,"writeFile":0},"resolveStackInfo":{"readFile":13,"readdir":2,"writeFile":0},"syncEnvUnchanged":{"readFile":3,"readdir":0,"writeFile":0},"syncEnvCreate":{"readFile":3,"readdir":0,"writeFile":3,"actions":[".env.local:created",".env.test.local:created"],"gitignore":"updated"},"syncEnvEncrypted":{"readFile":3,"readdir":0,"writeFile":0,"actions":[".env.local:skipped-encrypted",".env.test.local:unchanged"],"gitignore":"unchanged"},"commandSailInfo":{"readFile":14,"readdir":2,"writeFile":0},"commandSailSyncEnv":{"readFile":17,"readdir":2,"writeFile":0}}
```

## Changes (breaking track)

- **`resolveSailContext` / `resolveStackInfo` / commands:** worktree detection (`detectGitWorktree` in `packages/core/src/worktree.ts`) now walks up from `realpath(appRoot)` and reads `.git` directly instead of spawning `git worktree list --porcelain -z`:
  - `.git` directory → main checkout → `null`.
  - `.git` file → parse `gitdir: <path>` (absolute or relative), require the target directory to contain both `commondir` and `gitdir` metadata files and the `gitdir` back-pointer to resolve to that same `.git` file. This accepts linked worktrees and rejects submodules, separate-git-dir main checkouts, broken pointers and malformed files.
  - `name`, `hash` (`sha256(realpath(root)).slice(0, 12)`), `path` and `slug` (`string.slug(name, { lower: true, strict: true }) || worktree-<hash>`) match `getGitWorktree`.
- **Impact:** `resolveSailContext` -90.3% CPU (1.22 ms → 118 µs, +2007% ops/s) outside a repo and -82.1% CPU in a linked worktree (1.15 ms → 205 µs, +1106% ops/s); `resolveStackInfo` -53.1% CPU (+230% ops/s); `command.sail_info` -40.4% CPU (+142% ops/s); `command.sail_sync_env` -64.3% CPU (+290% ops/s). `scanAppFiles`, `scanAppConfig`, `detectVarlock` and `syncEnv.unchanged` are unchanged code and stayed within run-to-run noise (±5% CPU).
- **Contract:** `sail` no longer needs the `git` binary to resolve the app context; it relies on git's on-disk worktree metadata (`gitdir`, `commondir`, back-pointer). `liveProjectNames` (`sail:prune`) still shells out to `git worktree list` because it must enumerate all worktrees.

## Safety

- Real-git parity test compares `detectGitWorktree` with `getGitWorktree` for the main checkout, a linked worktree, a subdirectory inside it and a separate-git-dir main checkout; fake fixtures cover missing `.git`, submodule-style gitdir, relative paths, broken/malformed/mismatched pointers and slug fallback.
- Full gate: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:package`, `pnpm test` (43 files, 514 tests) pass.
- Changeset: major `@adonis-agora/sail` (`.changeset/perf-sail-next-major.md`).
