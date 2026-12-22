# Sail benchmark — 1.x (baseline → non-breaking)

## Setup

- Node v24.22.2, Linux x86_64 (shared 8-core host, high background load).
- Baseline: `origin/master` at `b2e552e` (1.0.2), installed + built in a detached worktree.
- Branch: `perf/1x-2026-12` built in this worktree.
- Workload (`bench/bench-sail.mjs`): fixture Adonis app with `package.json` (deps + `sail` config), `start/env.ts`, 8 `config/*.ts` files (database/drive/redis/mail/logger/session/limiter/queue), 2 migrations (one pgvector), `.env.schema` and `compose.yml`. Scenarios: pure `scanAppFiles`, `scanAppConfig`, `detectVarlock`, `resolveSailContext`, `resolveStackInfo`, `syncSailLocalEnvs` unchanged, and end-to-end `sail:info --json` / `sail:sync-env --json` commands via `AceFactory`. `node:fs/promises` is wrapped before the dist modules load to count deterministic reads/readdirs/writes.
- Measurement: `--compare` alternates baseline/branch child processes for 5 rounds; median with `[min–max]`. Shared host, so CPU ns/op is the stable signal; wall clock kept as required.

## Reproduce

```sh
# baseline detached worktree from origin/master
git worktree add --detach /tmp/sail-baseline origin/master
(cd /tmp/sail-baseline && pnpm install --frozen-lockfile && pnpm build)

flock /tmp/perfaudit-bench.lock -c 'taskset -c 2 \
  node --expose-gc bench/bench-sail.mjs \
  --compare /tmp/sail-baseline "$PWD" --rounds 5'
```

## Results (5 interleaved rounds, median [min–max])

| Scenario | Baseline ops/s | Branch ops/s | Wall delta | Baseline ns/op | Branch ns/op | Baseline cpu-ns/op | Branch cpu-ns/op | CPU delta |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| scanAppFiles | 11,481 [10,589–12,714] | 22,554 [17,937–25,139] | +96.4% | 87098.4 [78653.9–94434.8] | 44338.3 [39778.3–55751.2] | 87028.5 [78679.5–94450.5] | 44348.0 [39815.0–57827.5] | -49.0% |
| scanAppConfig | 1,408 [1,240–1,513] | 1,701 [1,352–1,861] | +20.8% | 710362.5 [661057.5–806749.5] | 588017.5 [537332.0–739543.4] | 709150.0 [657190.0–803005.0] | 579170.0 [534920.0–733290.0] | -18.3% |
| detectVarlock | 12,739 [10,833–12,916] | 14,126 [11,045–14,485] | +10.9% | 78500.9 [77421.5–92309.8] | 70792.4 [69037.2–90535.9] | 78519.0 [77412.0–92374.0] | 70862.0 [69115.0–88416.0] | -9.8% |
| resolveSailContext | 447 [382–483] | 436 [278–460] | -2.4% | 2239146.2 [2068606.2–2617390.0] | 2293478.4 [2172564.5–3593504.8] | 1070130.0 [1041630.0–1312660.0] | 1146570.0 [1058460.0–1766450.0] | +7.1% |
| resolveStackInfo | 219 [200–254] | 241 [174–267] | +9.8% | 4561812.0 [3935484.0–5002397.8] | 4155426.7 [3743556.5–5733423.1] | 3115300.0 [2757700.0–3394075.0] | 2716500.0 [2534750.0–3629025.0] | -12.8% |
| syncEnv.unchanged | 7,887 [6,996–8,327] | 8,414 [7,502–9,166] | +6.7% | 126783.9 [120090.9–142932.8] | 118843.5 [109099.1–133300.9] | 126892.0 [120198.0–143072.0] | 118016.0 [109218.0–133484.0] | -7.0% |
| command.sail_info | 205 [152–231] | 195 [131–221] | -4.8% | 4872505.3 [4337232.0–6566493.6] | 5115887.4 [4521196.8–7648783.5] | 3338500.0 [3103600.0–4426500.0] | 3532450.0 [3007050.0–4855550.0] | +5.8% |

Command scenarios are dominated by the `git worktree list` subprocess and host noise; their deterministic IO counts drop by 3 reads each.

## Deterministic counts (baseline → branch)

| command.sail_sync_env | 167 [143–216] | 189 [160–198] | +13.6% | 6001319.3 [4623638.9–6996706.9] | 5284549.0 [5047953.3–6243840.6] | 4130500.0 [3338000.0–4673100.0] | 3619850.0 [3327850.0–4348500.0] | -12.4% |

Deterministic counts (baseline → branch):
```json
baseline: {"scanAppFiles":{"readFile":0,"readdir":0,"writeFile":0,"evidence":11},"scanAppConfig":{"readFile":13,"readdir":2,"writeFile":0},"detectVarlock":{"readFile":2,"readdir":0,"writeFile":0},"resolveSailContext":{"readFile":1,"readdir":0,"writeFile":0},"resolveStackInfo":{"readFile":15,"readdir":2,"writeFile":0},"syncEnvUnchanged":{"readFile":3,"readdir":0,"writeFile":0},"syncEnvCreate":{"readFile":3,"readdir":0,"writeFile":3,"actions":[".env.local:created",".env.test.local:created"],"gitignore":"updated"},"syncEnvEncrypted":{"readFile":3,"readdir":0,"writeFile":0,"actions":[".env.local:skipped-encrypted",".env.test.local:unchanged"],"gitignore":"unchanged"},"commandSailInfo":{"readFile":17,"readdir":2,"writeFile":0},"commandSailSyncEnv":{"readFile":20,"readdir":2,"writeFile":0}}
branch:   {"scanAppFiles":{"readFile":0,"readdir":0,"writeFile":0,"evidence":11},"scanAppConfig":{"readFile":12,"readdir":2,"writeFile":0},"detectVarlock":{"readFile":2,"readdir":0,"writeFile":0},"resolveSailContext":{"readFile":1,"readdir":0,"writeFile":0},"resolveStackInfo":{"readFile":13,"readdir":2,"writeFile":0},"syncEnvUnchanged":{"readFile":3,"readdir":0,"writeFile":0},"syncEnvCreate":{"readFile":3,"readdir":0,"writeFile":3,"actions":[".env.local:created",".env.test.local:created"],"gitignore":"updated"},"syncEnvEncrypted":{"readFile":3,"readdir":0,"writeFile":0,"actions":[".env.local:skipped-encrypted",".env.test.local:unchanged"],"gitignore":"unchanged"},"commandSailInfo":{"readFile":14,"readdir":2,"writeFile":0},"commandSailSyncEnv":{"readFile":17,"readdir":2,"writeFile":0}}
```

## Optimizations (all non-breaking)

- **`scanAppFiles` (-49% CPU, -55% in prior run):** comment stripping now runs once per file instead of 2–3 times (`parseEnvTsKeys`/`parseRequiredEnvKeys`/`parseEnvGets`/`parseDbClient`/`DRIVE_DISK` reuse the stripped source via internal helpers), and `stripComments`/`stripLineComment` take no-comment/no-`//` fast paths. Public parser behavior is unchanged.
- **`scanAppConfig` (-18% CPU, reads 13→12):** `package.json` is read and parsed once (dependencies and `sail` config come from the same parse instead of `readSailConfig` re-reading it); `package.json`, `start/env.ts`, `config/` and `database/migrations/` load concurrently, and config files load concurrently while preserving readdir order in the result.
- **`resolveStackInfo` (-13% CPU, reads 15→13):** one shared `package.json` read is passed to context + scan (and varlock in `sail:info`/`sail:sync-env`, reads 17→14 and 20→17); compose-file read starts as soon as the context resolves and overlaps the scan.
- **`detectVarlock` (-10% CPU):** `.env.schema` and `package.json` are read concurrently.
- **`resolveSailContext`:** package.json read overlaps `getGitWorktree`; isolated interleaved A/B shows wall 3.07→2.53 ms and CPU 1.20→1.13 ms; the shared-host table row is within noise because the git subprocess dominates.
- **`syncEnv` (-7% CPU) / `syncSailLocalEnv`:** independent `.gitignore`, `.env.local` and `.env.test.local` reads run concurrently; writes and the returned `files` order stay deterministic.
- **`SailBaseCommand.docker()`:** `DockerCompose` is now dynamically imported on first use (type-only import at module load), so `sail:info`/`sail:sync-env` do not load `docker.js`; covered by a regression test, cold-import impact is below benchmark noise.

## Safety

- No public exports, signatures, defaults, error messages, output ordering or file contents changed.
- Deterministic outputs match baseline: same scan evidence/services/notes, same sync actions, same command JSON/exit codes, same write order.
- Added `test/hot_paths.spec.ts` covering single package.json read, scan/sail config merge, compose fallback, command sharing, malformed package.json, sync read/write order, and lazy `docker()`.
