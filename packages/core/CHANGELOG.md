# @adonis-agora/sail

## 1.0.3

### Patch Changes

- [#37](https://github.com/DavideCarvalho/adonis-agora-sail/pull/37) [`871f442`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/871f442179dd056e9423dde8b7dbd28544b0323a) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Performance: deduplicate comment stripping in the app scan, parallelize independent filesystem reads in `scanAppConfig`, `detectVarlock`, context resolution and local env sync, share a single `package.json` read across context/scan/varlock, and lazily import `DockerCompose` in `SailBaseCommand`. No behavior changes.

## 1.0.2

### Patch Changes

- [#35](https://github.com/DavideCarvalho/adonis-agora-sail/pull/35) [`8ee1150`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/8ee1150eb28b2c58dcb411138fdf7e23aa6025b2) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - chore(deps): refresh dependency versions within patch/minor ranges.

## 1.0.1

### Patch Changes

- [#28](https://github.com/DavideCarvalho/adonis-agora-sail/pull/28) [`039c2d2`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/039c2d23742403277b64ab6f14f517737fe5bcb6) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Harden env output: `sail:info --env` single-quotes a value only when it is not a plain shell word (ports, hosts and urls print unchanged), and the docs now recommend `eval "$(node ace sail:info --env)"`. The `.env.local` / `.env.test.local` / `.env.schema` writers spell each value so AdonisJS and varlock both read it back exactly (`$` escaped, quoted when a `#`, quote or edge space needs it) and refuse a value with a line break.

## 1.0.0

### Major Changes

- [#25](https://github.com/DavideCarvalho/adonis-agora-sail/pull/25) [`71d9c2c`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/71d9c2c3b3e5318166db6f5cac6e65a1a4436797) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - 1.0. Breaking changes, all covered with before/after snippets in the "Migrating to 1.0" docs page:
  
  - **Node.js 24 or newer.** `engines.node` is now `>=24`, the floor `@adonisjs/core` 7 declares (was `>=22`).
  - **`MINIO_SETUP_NOTE` is removed.** Import `OBJECT_STORAGE_SETUP_NOTE` instead: same string, and it applies to every object storage backend, not only MinIO.
  - **`AGENTS.md` sections without a checksum are no longer refreshed.** `sail:install` keeps a section whose start marker is a bare `<!-- sail:start -->` (written by sail 0.4 and earlier) as if it were edited by hand. Run `sail:install` once on the latest 0.x before upgrading, or delete the old section and re-run install on 1.0.

## 1.0.0-rc.0

### Major Changes

- [#25](https://github.com/DavideCarvalho/adonis-agora-sail/pull/25) [`71d9c2c`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/71d9c2c3b3e5318166db6f5cac6e65a1a4436797) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - 1.0. Breaking changes, all covered with before/after snippets in the "Migrating to 1.0" docs page:
  
  - **Node.js 24 or newer.** `engines.node` is now `>=24`, the floor `@adonisjs/core` 7 declares (was `>=22`).
  - **`MINIO_SETUP_NOTE` is removed.** Import `OBJECT_STORAGE_SETUP_NOTE` instead: same string, and it applies to every object storage backend, not only MinIO.
  - **`AGENTS.md` sections without a checksum are no longer refreshed.** `sail:install` keeps a section whose start marker is a bare `<!-- sail:start -->` (written by sail 0.4 and earlier) as if it were edited by hand. Run `sail:install` once on the latest 0.x before upgrading, or delete the old section and re-run install on 1.0.

## 0.6.1

### Patch Changes

- [#24](https://github.com/DavideCarvalho/adonis-agora-sail/pull/24) [`4e1e74b`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/4e1e74b7a734ef35a6c0fe5b2f741102e760dad1) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - perf: load sail commands lazily. The ace kernel reads every command loader's metadata on each `node ace` invocation (`serve`, `migration:run`, …), and the commands barrel used to import all fifteen commands and their dependencies (`yaml`, the app scanner) to answer it. It now answers from a `commands.json` index generated at build time and imports a command only when it runs (about 32 ms → 2 ms per `node ace` call), falling back to the eager list when no index is present. Also: `sail:up` and the service shells (`sail:psql`/`sail:mysql`/`sail:redis`) reuse their resolved context instead of running `git worktree list` a second time, `sail:info` and `sail:sync-env` read the varlock setup alongside the stack info, and `sail:prune` lists projects and volumes concurrently and stops independent orphan stacks in parallel.

## 0.6.0

### Minor Changes

- [#23](https://github.com/DavideCarvalho/adonis-agora-sail/pull/23) [`1280803`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/128080374a884b01d7d38d8f22634a1ddc34de80) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - New `sail:serve`: runs the app in the background (`node ace serve --hmr`, detached in its own process group) once per worktree, so several people or AI agents working on the same worktree share one process. The first call starts it on the worktree `serve` port — the same dot-env `PORT` + worktree offset `sail:share` exposes, forced through `PORT` so it works with or without the core worktree-port patch — and waits until it answers; later calls reuse it (`reused: true`, with `pid`, `local` and `startedBy`), and a call that lands mid-boot waits instead of racing a second process. `--status` reports, `--stop` stops the whole group (SIGINT, then SIGKILL after 10s), `--restart` is stop + start. `--watch` / `--no-hmr` pick the serve mode, `--by` (or `$SAIL_SERVE_BY`) records who started it, `--wait` bounds the boot wait. A port held by something sail did not start is refused; an app that dies or never answers fails with the last log lines in `hint`. State and logs live in `~/.sail/serve/<project>.{json,log}`. The managed `AGENTS.md` block now tells agents to use it instead of starting their own `serve`.

## 0.5.0

### Minor Changes

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:install` no longer provisions object storage for an s3 disk picked through the environment. The stock `config/drive.ts` reads `default: env.get('DRIVE_DISK')`, usually `fs` in development, so — like a session or lock store chosen through env — sail now says it cannot tell and points at `--object-storage`, instead of starting a container nobody uses. A `DRIVE_DISK` enum that only admits `s3` still counts.
  
  Preferences now persist under a `sail` key in `package.json`: `objectStorage`, `exclude` (service names, or `object-storage` for the whole slot) and `images`. `--exclude=<service>` records an exclusion, so a service you removed from `compose.yml` does not come back on the next plain install; `--services` still wins over it.

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Support Node.js 22 again: `engines.node` is `>=22`, and CI runs the test suite on 22, 24 and 26. Sail itself uses nothing newer than Node 22 (the whole suite passes on 22.21.1), and real AdonisJS 7 apps pinned to 22 were running it fine while the `>=24` floor made package managers flag it. `@adonisjs/core` 7 still declares `>=24` for itself, so a warning on 22 is now about the framework, not about sail.

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Object storage is now one slot with four S3-compatible backends: **RustFS** (the default for new installs), **SeaweedFS**, **Garage** and **MinIO**. MinIO stopped publishing community images in October 2025 and archived its repository in April 2026 — `minio/minio` can no longer be pulled — so new MinIO blocks use Chainguard's free rebuild (`cgr.dev/chainguard/minio`), and install notes an existing `minio/minio` image with the two ways out.
  
  Pick a backend with `node ace sail:install --object-storage=<backend>`; the choice is saved to `package.json` as `sail.objectStorage`. All four serve the same `local` bucket, region `us-east-1` and app env, and `sail:info` shows each one's ports and dashboard (RustFS console, SeaweedFS filer browser, MinIO console; Garage has none). The bucket now exists once `sail:up` returns: SeaweedFS and Garage (single-node mode, which also lays out the cluster and imports the key) create it at boot, and for RustFS and MinIO `sail:up` runs one idempotent step inside the container after the healthchecks pass. A compose file that already runs a backend keeps it; asking for another one explains how to switch instead of running two. The install note now asks for `forcePathStyle: true` next to the endpoint, and only for what the s3 disk is missing.
  
  The exported `AGENTS_MD_START` is now the marker's prefix (`<!-- sail:start`), since the marker carries a checksum.

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The Postgres image is configurable (`"sail": { "images": { "postgres": "postgres:16" } }` in `package.json`), and pgvector is detected: when a migration under `database/migrations/` creates the `vector` extension, a new `postgres` block runs `pgvector/pgvector:pg17` — the same major as `postgres:17` — or the pgvector build of the configured major. Existing blocks are never rewritten; install notes the image to switch to instead.

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:prune` now finds what deleted worktrees really leave behind. It lists stopped compose projects too (`docker compose ls --all`), so a worktree whose stack was stopped before it was deleted is no longer invisible, and it looks for orphan **volumes** on their own: the volumes of orphan stacks, plus sail's volumes (`sail-postgres`, `sail-redis`, …) of projects that have no container left and match no worktree `git worktree list` still knows — the case of a worktree that was `sail:down`-ed and then removed, where only the data remains.
  
  `--dry-run` lists those volumes next to the stacks (`volumes` in the JSON payload), and `--volumes` — the same opt-in as `sail:down --volumes` — deletes them, by name when `compose down --volumes` can no longer reach them (`removedVolumes`). Without the flag, prune ends by saying how many volumes it kept and how to delete them. When git cannot list the worktrees, only the orphan stacks' own volumes are considered.

### Patch Changes

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:install` no longer resets a hand-edited `AGENTS.md` section. The start marker now carries a checksum of the text sail wrote (`<!-- sail:start checksum=… -->`): while the section still matches it, install refreshes it to the current wording; once someone translated or reworded it, install leaves the file byte for byte and reports `kept`. Sections written by 0.4 (no checksum) are refreshed only while they hold the stock text. Delete the section to get the stock text back.

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Two env fixes. `sail:install` leaves `.env` and `.env.example` ending with a newline (the codemods' editor wrote none, so the next `echo KEY=value >> .env` glued onto the last key). And the env sail syncs into `.env.local` now blanks `REDIS_PASSWORD`: sail's Redis has no auth, and a production password in `.env` was still being sent to it. The key is left out when `start/env.ts` declares it required, where an empty value would fail boot.

- [#19](https://github.com/DavideCarvalho/adonis-agora-sail/pull/19) [`036ffdf`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/036ffdfb1352b592950e997d6840d0a230740fe5) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The object storage validations `sail:install` adds to `start/env.ts` are `.optional()`: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `S3_BUCKET` and `S3_ENDPOINT` were required, which broke production and CI boots where those keys do not exist. And sail now writes the object storage env under the names the app's s3 disk actually reads: with `accessKeyId: env.get('S3_ACCESS_KEY')` in `config/drive.ts`, install, `sail:up` and `sail:info` use `S3_ACCESS_KEY`, a literal region gets no key, and `forcePathStyle: env.get(…)` gets `true` — no more `AWS_*` keys nothing reads.

## 0.4.0

### Minor Changes

- [#15](https://github.com/DavideCarvalho/adonis-agora-sail/pull/15) [`387aafc`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/387aafcc06756e7b1be21a2956e422283692f057) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Drop Node.js 20 and 22: `engines.node` is now `>=24`. Node 20 reached end-of-life on 2026-04-30, and AdonisJS 7, which these packages require as a peer, needs Node 24 or later (`@adonisjs/core` declares `engines.node >=24.0.0`). The supported lines are the ones Node still maintains that AdonisJS 7 accepts: 24 and 26, both tested in CI.

## 0.3.0

### Minor Changes

- [#10](https://github.com/DavideCarvalho/adonis-agora-sail/pull/10) [`3005508`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/300550828f14e78089115370e3c669f24fe49faf) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - New `sail:domain` command: serve the app on `<project>.localhost` / `<project>.test` instead of a worktree-shifted port. Opt-in per app and per machine — until `sail:domain --enable` runs, no proxy exists and every other command behaves exactly as before.
  
  Enabling registers the app with a shared Traefik proxy (one per machine, since ports 80 and 443 only fit once) that routes the hostname, and any subdomain of it, to the host port this worktree's `serve` listens on. Subdomains are covered on purpose: tenant-per-subdomain apps are the case bare ports hurt most. `sail:up` re-points the route when the port moves, so a renamed worktree or a changed `PORT` keeps working without intervention.
  
  How the proxy reaches back to the host is platform-specific and generated accordingly: on Linux it shares the host network, because from the bridge the app sits behind the host's `INPUT` chain and any machine with ufw enabled drops that traffic into a 504; on macOS and Windows it publishes 80/443 off the bridge and targets `host.docker.internal`, which is what works there. `--enable` also looks the hostnames up through the system resolver and warns when they do not answer — `*.localhost` is resolved internally by browsers but not necessarily by curl, Node or a database GUI.
  
  HTTPS is issued with mkcert when the binary is present, covering the hostnames and their wildcards; without it the proxy serves plain HTTP and says so. Sail never runs `mkcert -install` and never installs a DNS resolver — both need root, so `sail:domain --install` prints the platform's instructions instead. `SAIL_DOMAIN` in `.env` pins the hostname when a team wants to agree on one.

### Patch Changes

- [#10](https://github.com/DavideCarvalho/adonis-agora-sail/pull/10) [`3005508`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/300550828f14e78089115370e3c669f24fe49faf) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:install` reports the env wiring it actually performed. The AdonisJS codemods catch their own failures — a missing `@adonisjs/assembler`, no `tsconfig.json` in the app root, a `start/env.ts` without `Env.create`, a `.env` that does not exist yet — and report them through the logger rather than throwing, so "it did not throw" was never evidence of a write. Install now reads the files back and, when nothing changed, says so and prints the snippet to paste instead of claiming `start/env.ts validations added (…)` for a file it never touched. The degradation branch that message lives in was unreachable until now.
  
  Under `--json` the codemods are muted through their own `useLogger()` hook, so stdout stays the single parseable document the flag promises — their progress lines used to sit next to the report and break every consumer that pipes it into a parser.

- [#10](https://github.com/DavideCarvalho/adonis-agora-sail/pull/10) [`3005508`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/300550828f14e78089115370e3c669f24fe49faf) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Two exits now keep the one-JSON-document-per-command contract they were breaking. Declining `sail:down --volumes`'s confirmation printed a plain log line even under `--json`, which is the one output a consumer cannot parse; it reports `{ "status": "aborted", "message": … }` now. And `sail:sync-env --json` reported `"status": "synced"` while skipping an encrypted file and exiting `1` — the payload contradicted the exit code for the one consumer that reads both. It reports `"skipped"` in that case.
  
  Both were found by the new command-level test suite, which is the first thing in this package to exercise the commands rather than the modules under them.

- [#10](https://github.com/DavideCarvalho/adonis-agora-sail/pull/10) [`3005508`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/300550828f14e78089115370e3c669f24fe49faf) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Three scan corrections, all found by running the detector against real AdonisJS applications rather than hand-written snippets.
  
  `APP_NAME` no longer produces a note. Every stock `config/logger.ts` reads it and no starter kit declares it in `start/env.ts`, so sail was telling every user, on their very first install, to go fix a file that was already correct.
  
  A store selected through the environment (`default: env.get('LOCK_STORE')`, the shape `config/lock.ts`, `config/limiter.ts` and `config/session.ts` ship with) is reported as unresolvable instead of unselected. The value lives in `.env`, so no amount of reading the file settles it — and "select it and re-run install" is advice for something the user has probably already done.
  
  `drivers.redis(...)` counts as redis evidence, alongside `transports.redis(...)` and `admissions.redis(...)`. It is how `@adonisjs/queue` and bentocache name the same thing, and an app using either without `@adonisjs/redis` in its dependencies was missed entirely.

## 0.2.3

### Patch Changes

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:up` and `sail:sync-env` report a skipped encrypted `.env.local` with the same sentence, pointing at `node ace sail:info --env` and your secret manager. The two commands still differ in severity on purpose — `sync-env` fails (its one job could not be done) while `up` warns and succeeds (the stack came up) — but the wording no longer drifts between them.

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Commands now exit with the code of whatever actually failed. `failJsonAware` used to assign `1` after the caller had already stored the child's status, so a failing `docker compose up`, `sail:logs`, `sail:down` or one-shot `sail:psql` collapsed to `1` while the message still quoted the real code (`sail:psql failed (exit 3)`). A failing query now fails the surrounding script with the status the query produced; sail's own refusals (missing compose file, unusable docker, flag conflicts) still exit `1`.

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:up` probes the stack's host ports before touching docker and fails loud naming the holder (`:5621 (held by shop-main-postgres-1)`) when another stack already owns one — instead of starting cross-wired onto the wrong database. Ports the stack itself publishes are subtracted, so re-running `up` on a live stack stays a silent success, and the probe is scoped to the services the compose file declares: a postgres-only stack is never blocked by someone else's MySQL on 3306.

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:share --json` prints exactly one JSON document. The base-port fallback notice and the "nothing is listening" warning used to be printed as their own objects before the result, so stdout was a sequence a consumer had to read until it saw a `url`; they now ride along as `notice` / `warning` on the result object. The URL scanner also detaches from the child's streams once the tunnel URL is known — it kept appending every line cloudflared logged to an in-memory buffer for the life of the tunnel.

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The service shells' non-interactive hint puts ace flags before the `--` separator. It used to suggest `node ace sail:psql -- -c 'select 1' --json`, which hands `--json` to `psql` instead of ace — copy-pasting the hint could only fail. It now reads `node ace sail:psql --json -- -c 'select 1'`.

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - `sail:sync-env` exits `1` for a skipped encrypted `.env.local` in JSON mode too. The exit code was assigned while printing the human warnings, after the `--json` path had already returned, so the same condition failed for a human and succeeded for an agent — which is exactly the consumer that cannot see the warning.

- [#4](https://github.com/DavideCarvalho/adonis-agora-sail/pull/4) [`bb82760`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/bb82760133c5797d50db0e438af443228cdb9995) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Declare the Adonis env access idioms in the `.env.schema` sail manages, so `varlock audit` stops reporting every key as unreferenced. The audit's built-in patterns only see bare `process.env.X`-style identifiers, which an Adonis app never writes — config and app code go through `env.get('DB_HOST')`, and the keys the framework itself reads (`HOST`, `PORT`, `LOG_LEVEL`) only ever appear as `KEY: Env.schema.…()` declarations in `start/env.ts`. Sail now emits two `@auditExtraPatterns()` root decorators covering both, one call per idiom so each keeps its own explanatory comment.
  
  They are root decorators, so they only mean anything above the `# ---` divider: a schema created from scratch gets a real root section (header, the two lines, divider, then the managed item block), and an existing schema that has a divider gets them inserted right above it. A schema that already declares `@auditExtraPatterns` anywhere — sail's line or a hand-written one for your own config wrapper — is left completely alone, since calls merge additively and a second copy would just double the scan. A schema with no divider at all is reported, not rewritten: inserting one would silently reinterpret the file's leading comments as root decorators, so install prints the lines and where they go, like it already does for `MAIL_MAILER` and `DRIVE_DISK`.

## 0.2.2

### Patch Changes

- [`e389934`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/e389934f67fcdcc8046c7e85fb6bd5c719bdf490) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Correct the `DockerCompose.logs()` doc comment: it only streams to the terminal when `follow` is set, otherwise the output is returned in the `RunResult`.

## 0.2.1

### Patch Changes

- [`36d041b`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/36d041b1d7125e1c207cfd7af6fca07485c16a2c) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Correct the `buildSailEnvBlock` doc comment: the `.env.local` block it builds does carry the services' fixed dev credentials, which is why the file is git-ignored.

- [`6ed1fb4`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/6ed1fb4f4dc65590f66918c90b44b23c6622bb12) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Mark sail-managed connection coordinates (hosts, ports, buckets, regions, endpoints) `@public` in the generated `.env.schema` section. They are loopback dev addresses, not secrets — without this, varlock's log redaction turns every `127.0.0.1` in terminal output into `lo▒▒▒▒▒`. Credentials stay sensitive by default.

## 0.2.0

### Minor Changes

- [`c1c9b2d`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/c1c9b2d5eac3210e157188ab9958d9ce91a3ac42) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - App-aware detection and env wiring. `sail:install` now scans `start/env.ts` + `config/*.ts` on top of `package.json`: first-party configs pin their service, active `store: 'lucid'` selections in `@adonis-agora/*` configs count as database evidence, commented-out alternatives are ignored, and a dependency contradicted by its config is skipped with a note. Install also adds missing `start/env.ts` validations and `.env`/`.env.example` defaults via the codemods (append-only, existing values never overwritten). `sail:up`/`sail:sync-env` sync worktree ports into `.env.local` + `.env.test.local` for every app (Adonis loads them over `.env`), and MinIO now emits the stock `AWS_*`/`S3_BUCKET`/`S3_ENDPOINT` keys `config/drive.ts` actually reads.

- [`c1c9b2d`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/c1c9b2d5eac3210e157188ab9958d9ce91a3ac42) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Initial release: Docker-powered local dev environment for AdonisJS. `sail:install` auto-detects services and generates a worktree-agnostic `compose.yml`, `sail:up/down/ps/logs/info/exec/prune` wrap compose with per-worktree isolated projects, deterministic shifted ports and agent-friendly JSON output.

- [`c1c9b2d`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/c1c9b2d5eac3210e157188ab9958d9ce91a3ac42) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Service shells and sharing. New `sail:psql`, `sail:mysql` and `sail:redis` commands open the service client's REPL on a terminal, or run a captured one-shot with a propagated exit code when given args (`sail:psql -- -c 'select 1'`) — the agent-safe form, since a bare invocation fails without a TTY instead of hanging. New `sail:share` exposes the worktree's `serve` port on a public `*.trycloudflare.com` URL via cloudflared (no account needed) for previews and webhook integrations; the port resolves exactly like `serve` does, `--json` prints one `{ url, local }` line and keeps running until killed. When the worktree port is closed but the base `PORT` answers (a core without the worktree-port patch), it shares the base port instead and says so.

- [`c1c9b2d`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/c1c9b2d5eac3210e157188ab9958d9ce91a3ac42) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Varlock integration (opt-in by detection): when the app uses varlock (`.env.schema` or the `varlock` dependency), `sail:install` declares the services' connection keys in the schema (append-only, `@tag(sail)`, main-checkout defaults), while `sail:up` and the new `sail:sync-env` sync per-worktree ports into the sail-managed block of `.env.local` — so `varlock run -- node ace serve --hmr` picks up the right ports in every worktree. Non-varlock apps are untouched.

### Patch Changes

- [`c1c9b2d`](https://github.com/DavideCarvalho/adonis-agora-sail/commit/c1c9b2d5eac3210e157188ab9958d9ce91a3ac42) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Fixes found by live-testing against two real apps. `ace configure @adonis-agora/sail` failed with "does not export the configure hook" because ace imports the package root — `configure` is now re-exported from the main entrypoint (runtime-framework-free, the hook file only imports `type Configure`). `sail:ps` no longer lists each published port twice on compose v5 (IPv4 + IPv6 entries are deduped).
