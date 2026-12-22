// Reproducible benchmark for @adonis-agora/sail hot paths.
//
// Usage:
//   node bench/bench-sail.mjs [--root <repo-root>] [--json]
//   node bench/bench-sail.mjs --compare <baseline-root> <branch-root> [--rounds 5]
//
// Runs against the built dist of <repo-root> (defaults to this repo). With
// --compare it alternates baseline/branch child processes for N rounds and
// reports median [min-max] ops/sec, ns/op and CPU ns/op. Deterministic
// filesystem IO counts are captured by wrapping `node:fs/promises` before the
// dist modules load. Wrap wall-clock runs in
// `flock /tmp/perfaudit-bench.lock -c '...'` on a shared machine.
import { execFileSync } from 'node:child_process';
import fsp from 'node:fs/promises';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const args = process.argv.slice(2);

function argValue(flag, fallback) {
  const i = args.indexOf(flag);
  return i === -1 ? fallback : args[i + 1];
}

const compareAt = args.indexOf('--compare');
if (compareAt !== -1) {
  const baseline = resolve(args[compareAt + 1]);
  const branch = resolve(args[compareAt + 2]);
  const rounds = Number(argValue('--rounds', '5'));
  const results = { baseline: [], branch: [] };
  for (let r = 0; r < rounds; r++) {
    const order =
      r % 2 === 0
        ? [
            ['baseline', baseline],
            ['branch', branch],
          ]
        : [
            ['branch', branch],
            ['baseline', baseline],
          ];
    for (const [label, root] of order) {
      const out = execFileSync(
        process.execPath,
        ['--expose-gc', fileURLToPath(import.meta.url), '--root', root, '--json'],
        { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
      );
      results[label].push(JSON.parse(out.trim().split('\n').at(-1)));
    }
  }
  printCompare(results, rounds);
  process.exit(0);
}

const root = resolve(argValue('--root', repoRoot));
const dist = (p) => pathToFileURL(join(root, 'packages/core/dist', p)).href;
const gc = globalThis.gc ?? (() => {});

function measureSync(fn, iterations) {
  const warmup = Math.max(1, Math.floor(iterations / 5));
  for (let i = 0; i < warmup; i++) fn(i);
  gc();
  const cpuBefore = process.cpuUsage();
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) fn(i);
  const elapsedNs = Number(process.hrtime.bigint() - t0);
  const cpu = process.cpuUsage(cpuBefore);
  return {
    iterations,
    nsPerOp: elapsedNs / iterations,
    opsPerSec: (iterations / elapsedNs) * 1e9,
    cpuNsPerOp: ((cpu.user + cpu.system) * 1000) / iterations,
  };
}

async function measureAsync(fn, iterations) {
  const warmup = Math.max(1, Math.floor(iterations / 5));
  for (let i = 0; i < warmup; i++) await fn(i);
  gc();
  const cpuBefore = process.cpuUsage();
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) await fn(i);
  const elapsedNs = Number(process.hrtime.bigint() - t0);
  const cpu = process.cpuUsage(cpuBefore);
  return {
    iterations,
    nsPerOp: elapsedNs / iterations,
    opsPerSec: (iterations / elapsedNs) * 1e9,
    cpuNsPerOp: ((cpu.user + cpu.system) * 1000) / iterations,
  };
}

const SailInfo = (await import(dist('commands/sail_info.js'))).default;

// ---- Wrap fs/promises to count deterministic IO ---------------------------
const orig = {
  readFile: fsp.readFile.bind(fsp),
  readdir: fsp.readdir.bind(fsp),
  writeFile: fsp.writeFile.bind(fsp),
};
let io = { readFile: 0, readdir: 0, writeFile: 0 };
fsp.readFile = (...callArgs) => {
  io.readFile++;
  return orig.readFile(...callArgs);
};
fsp.readdir = (...callArgs) => {
  io.readdir++;
  return orig.readdir(...callArgs);
};
fsp.writeFile = (...callArgs) => {
  io.writeFile++;
  return orig.writeFile(...callArgs);
};
syncBuiltinESMExports();

function resetIo() {
  io = { readFile: 0, readdir: 0, writeFile: 0 };
}

const { scanAppConfig, scanAppFiles } = await import(dist('src/app_scan.js'));
const { resolveStackInfo } = await import(dist('src/info.js'));
const { detectVarlock, buildSailEnvBlock } = await import(dist('src/varlock.js'));
const { syncSailLocalEnvs } = await import(dist('src/dotenv.js'));
const { resolveSailContext } = await import(dist('src/context.js'));
const SailSyncEnv = (await import(dist('commands/sail_sync_env.js'))).default;
const { AceFactory } = await import(
  pathToFileURL(
    createRequire(join(root, 'packages/core/package.json')).resolve('@adonisjs/core/factories'),
  ).href
);

// ---- Fixture app on disk --------------------------------------------------
const pkg = {
  name: '@acme/shop',
  dependencies: {
    '@adonisjs/core': '^7.0.0',
    '@adonisjs/lucid': '^22.0.0',
    pg: '^8.0.0',
    '@adonisjs/redis': '^10.0.0',
    '@adonisjs/mail': '^10.0.0',
    '@adonisjs/drive': '^4.0.0',
  },
  devDependencies: {
    varlock: '^1.26.0',
  },
  sail: { exclude: ['mailpit'], objectStorage: 'minio' },
};

const envTs = `import { Env } from '@adonisjs/env'
import { defineConfig } from '@adonisjs/core/env'

// App
export default defineConfig({
  APP_NAME: Env.schema.string(),
  APP_KEY: Env.schema.string(),
  APP_PORT: Env.schema.number.optional(),
  HOST: Env.schema.string({ format: 'host' }).optional(),
  LOG_LEVEL: Env.schema.enum(['fatal', 'error', 'warn', 'info'] as const).optional(),

  // Database (lucid)
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string(),

  // Redis
  REDIS_HOST: Env.schema.string({ format: 'host' }),
  REDIS_PORT: Env.schema.number(),
  REDIS_PASSWORD: Env.schema.string.optional(),

  // Mail (commented alternative)
  SMTP_HOST: Env.schema.string({ format: 'host' }),
  SMTP_PORT: Env.schema.number(),
  // MAIL_MAILER: Env.schema.enum(['smtp', 'log'] as const).optional(),

  // Drive
  DRIVE_DISK: Env.schema.enum(['fs', 's3'] as const).optional(),
  AWS_ACCESS_KEY_ID: Env.schema.string.optional(),
  AWS_SECRET_ACCESS_KEY: Env.schema.string.optional(),
  AWS_REGION: Env.schema.string.optional(),
  S3_BUCKET: Env.schema.string.optional(),
  S3_ENDPOINT: Env.schema.string.optional(),
})
`;

const databaseTs = `import env from '#start/env'
import { defineConfig } from '@adonisjs/lucid'

// const client = 'mysql'
export default defineConfig({
  connection: 'postgres',
  connections: {
    postgres: {
      client: 'pg',
      connection: {
        host: env.get('DB_HOST'),
        port: env.get('DB_PORT'),
        user: env.get('DB_USER'),
        password: env.get('DB_PASSWORD'),
        database: env.get('DB_DATABASE'),
      },
      migrations: { naturalSort: true, paths: ['database/migrations'] },
    },
  },
})
`;

const driveTs = `import env from '#start/env'
import { defineConfig } from '@adonisjs/drive'

// disks.s3({ ... }) alternative
export default defineConfig({
  default: env.get('DRIVE_DISK'),
  disks: {
    s3: {
      driver: 's3',
      visibility: 'public',
      region: env.get('AWS_REGION'),
      bucket: env.get('S3_BUCKET'),
      endpoint: env.get('S3_ENDPOINT'),
      accessKeyId: env.get('AWS_ACCESS_KEY_ID'),
      secretAccessKey: env.get('AWS_SECRET_ACCESS_KEY'),
      forcePathStyle: true,
    },
    fs: { driver: 'fs', root: 'storage' },
  },
})
`;

const redisTs = `import env from '#start/env'
import { defineConfig } from '@adonisjs/redis'

export default defineConfig({
  connection: 'main',
  connections: {
    main: {
      host: env.get('REDIS_HOST'),
      port: env.get('REDIS_PORT'),
      password: env.get('REDIS_PASSWORD'),
    },
  },
})
`;

const mailTs = `import env from '#start/env'
import { defineConfig } from '@adonisjs/mail'

export default defineConfig({
  default: 'smtp',
  mailers: {
    smtp: {
      transport: 'smtp',
      host: env.get('SMTP_HOST'),
      port: env.get('SMTP_PORT'),
    },
  },
})
`;

const loggerTs = `import env from '#start/env'
import { defineConfig } from '@adonisjs/core/logger'

export default defineConfig({
  default: 'app',
  loggers: {
    app: {
      name: env.get('APP_NAME'),
      level: env.get('LOG_LEVEL'),
    },
  },
})
`;

const sessionTs = `import env from '#start/env'
import { defineConfig } from '@adonisjs/session'

export default defineConfig({
  // store: 'redis',
  store: env.get('SESSION_STORE'),
  stores: {
    lucid: { driver: 'lucid' },
    memory: { driver: 'memory' },
    redis: { driver: 'redis', connection: 'main' },
  },
})
`;

const limiterTs = `import { defineConfig } from '@adonisjs/limiter'

export default defineConfig({
  // lucid: stores.lucid(),
  store: 'lucid',
  stores: {
    lucid: { driver: 'lucid' },
    redis: { driver: 'redis', connection: 'main' },
  },
})
`;

const queueTs = `import { defineConfig } from '@adonisjs/queue'

export default defineConfig({
  // store: 'lucid',
  store: 'redis',
  stores: {
    redis: { driver: 'redis' },
    memory: { driver: 'memory' },
  },
})
`;

const migrations = {
  '0001_create_users_table.ts': `import { BaseSchema } from '@adonisjs/lucid/schema'
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('users', (table) => {
      table.increments('id')
      table.string('email').unique()
    })
  }
}
`,
  '0002_enable_vector_extension.ts': `import { BaseSchema } from '@adonisjs/lucid/schema'
export default class extends BaseSchema {
  async up() {
    this.schema.raw('CREATE EXTENSION IF NOT EXISTS vector')
  }
}
`,
};

const files = {
  'package.json': `${JSON.stringify(pkg, null, 2)}\n`,
  'start/env.ts': envTs,
  'config/database.ts': databaseTs,
  'config/drive.ts': driveTs,
  'config/redis.ts': redisTs,
  'config/mail.ts': mailTs,
  'config/logger.ts': loggerTs,
  'config/session.ts': sessionTs,
  'config/limiter.ts': limiterTs,
  'config/queue.ts': queueTs,
  'database/migrations/0001_create_users_table.ts': migrations['0001_create_users_table.ts'],
  'database/migrations/0002_enable_vector_extension.ts':
    migrations['0002_enable_vector_extension.ts'],
  'compose.yml': `services:
  postgres:
    image: postgres:17
  redis:
    image: redis:7
`,
  '.env.schema': `# @defaultSensitive=false
# ---
# @tag(sail)
DB_HOST=127.0.0.1
`,
};

const appDir = await fsp.mkdtemp(join(tmpdir(), 'sail-bench-app-'));
const gitRoot = await fsp.mkdtemp(join(tmpdir(), 'sail-bench-git-'));
const gitMain = join(gitRoot, 'main');
const gitWorktree = join(gitRoot, 'Feature Login');
const syncDir = await fsp.mkdtemp(join(tmpdir(), 'sail-bench-sync-'));
const syncCreateDir = await fsp.mkdtemp(join(tmpdir(), 'sail-bench-create-'));
const syncEncryptedDir = await fsp.mkdtemp(join(tmpdir(), 'sail-bench-encrypted-'));

for (const [name, contents] of Object.entries(files)) {
  const target = join(appDir, name);
  await fsp.mkdir(dirname(target), { recursive: true });
  await orig.writeFile(target, contents, 'utf8');
}

await fsp.mkdir(gitMain, { recursive: true });
const git = (...gitArgs) =>
  execFileSync('git', gitArgs, { cwd: gitMain, encoding: 'utf8', stdio: 'ignore' });
git('init', '-q');
git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'x');
git('worktree', 'add', '-q', '-b', 'bench-worktree', gitWorktree);
await orig.writeFile(
  join(gitWorktree, 'package.json'),
  `${JSON.stringify(pkg, null, 2)}\n`,
  'utf8',
);

const appUrl = pathToFileURL(`${appDir}/`);
const gitWorktreeUrl = pathToFileURL(`${gitWorktree}/`);
const resolved = await resolveStackInfo(appUrl);
const appEnv = resolved.info.appEnv;
const block = buildSailEnvBlock(appEnv);

for (const dir of [syncDir, syncEncryptedDir]) {
  await orig.writeFile(join(dir, '.gitignore'), '.env.local\n.env.test.local\n', 'utf8');
  await orig.writeFile(join(dir, '.env.local'), `${block}\n`, 'utf8');
  await orig.writeFile(join(dir, '.env.test.local'), `${block}\n`, 'utf8');
}
await orig.writeFile(
  join(syncEncryptedDir, '.env.local'),
  'DB_PASSWORD=varlock(local:abc)\n',
  'utf8',
);

// Ace kernel for end-to-end command runs (created once; commands are fresh).
const kernel = await new AceFactory().make(appUrl);
kernel.ui.switchMode('raw');

// ---- Scenarios ------------------------------------------------------------
const scenarios = [];
const counts = {};
function scenario(name, fn, iterations) {
  scenarios.push({ name, result: measureSync(fn, iterations) });
}
async function scenarioAsync(name, fn, iterations) {
  scenarios.push({ name, result: await measureAsync(fn, iterations) });
}
async function captureCounts(name, fn) {
  resetIo();
  await fn();
  counts[name] = { ...io };
}

const dependencies = { ...pkg.dependencies, ...pkg.devDependencies };
const configs = {
  'database.ts': databaseTs,
  'drive.ts': driveTs,
  'redis.ts': redisTs,
  'mail.ts': mailTs,
  'logger.ts': loggerTs,
  'session.ts': sessionTs,
  'limiter.ts': limiterTs,
  'queue.ts': queueTs,
};
const scanInput = {
  dependencies,
  envTs,
  configs,
  migrations,
  config: { exclude: ['mailpit'], images: {}, objectStorage: 'minio' },
};
scenario('scanAppFiles', () => scanAppFiles(scanInput), 2_000);
await captureCounts('scanAppFiles', () => scanAppFiles(scanInput));
counts.scanAppFiles.evidence = scanAppFiles(scanInput).evidence.length;

await scenarioAsync('scanAppConfig', () => scanAppConfig(appUrl), 200);
await captureCounts('scanAppConfig', () => scanAppConfig(appUrl));

await scenarioAsync('detectVarlock', () => detectVarlock(appUrl), 1_000);
await captureCounts('detectVarlock', () => detectVarlock(appUrl));

await scenarioAsync('resolveSailContext', () => resolveSailContext(appUrl), 100);
await captureCounts('resolveSailContext', () => resolveSailContext(appUrl));

await scenarioAsync('resolveSailContext.worktree', () => resolveSailContext(gitWorktreeUrl), 100);
await captureCounts('resolveSailContextWorktree', () => resolveSailContext(gitWorktreeUrl));

await scenarioAsync('resolveStackInfo', () => resolveStackInfo(appUrl), 40);
await captureCounts('resolveStackInfo', () => resolveStackInfo(appUrl));

await scenarioAsync('syncEnv.unchanged', () => syncSailLocalEnvs(syncDir, appEnv), 500);
await captureCounts('syncEnvUnchanged', () => syncSailLocalEnvs(syncDir, appEnv));
resetIo();
const createResult = await syncSailLocalEnvs(syncCreateDir, appEnv);
counts.syncEnvCreate = {
  ...io,
  actions: createResult.files.map((f) => `${f.file}:${f.action}`),
  gitignore: createResult.gitignore,
};
resetIo();
const encryptedResult = await syncSailLocalEnvs(syncEncryptedDir, appEnv);
counts.syncEnvEncrypted = {
  ...io,
  actions: encryptedResult.files.map((f) => `${f.file}:${f.action}`),
  gitignore: encryptedResult.gitignore,
};

async function runCommand(CommandClass, argv) {
  const command = await kernel.create(CommandClass, argv);
  await command.exec();
  kernel.ui.logger.flushLogs();
  return command.exitCode;
}
await scenarioAsync('command.sail_info', () => runCommand(SailInfo, ['--json']), 20);
await captureCounts('commandSailInfo', () => runCommand(SailInfo, ['--json']));
await scenarioAsync('command.sail_sync_env', () => runCommand(SailSyncEnv, ['--json']), 20);
await captureCounts('commandSailSyncEnv', () => runCommand(SailSyncEnv, ['--json']));

await fsp.rm(appDir, { recursive: true, force: true });
await fsp.rm(gitRoot, { recursive: true, force: true });
await fsp.rm(syncDir, { recursive: true, force: true });
await fsp.rm(syncCreateDir, { recursive: true, force: true });
await fsp.rm(syncEncryptedDir, { recursive: true, force: true });

if (args.includes('--json')) {
  console.log(JSON.stringify({ root, scenarios, counts }));
} else {
  console.log(`# sail benchmark — ${root}`);
  for (const { name, result } of scenarios) {
    console.log(
      `${name.padEnd(38)} ${Math.round(result.opsPerSec).toLocaleString('en-US').padStart(12)} ops/s  ` +
        `${result.nsPerOp.toFixed(1).padStart(9)} ns/op  ${result.cpuNsPerOp.toFixed(1).padStart(8)} cpu-ns/op`,
    );
  }
  console.log('deterministic counts:', JSON.stringify(counts));
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}
function stats(values) {
  return { median: median(values), min: Math.min(...values), max: Math.max(...values) };
}
function printCompare(results, rounds) {
  const names = results.baseline[0].scenarios.map((s) => s.name);
  console.log(`# sail benchmark — interleaved ${rounds} rounds, median [min–max]`);
  console.log(
    '| Scenario | Baseline ops/s | Branch ops/s | Wall delta | Baseline ns/op | Branch ns/op | Baseline cpu-ns/op | Branch cpu-ns/op | CPU delta |',
  );
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const name of names) {
    const pick = (side, field) =>
      stats(results[side].map((r) => r.scenarios.find((s) => s.name === name).result[field]));
    const b = pick('baseline', 'opsPerSec');
    const c = pick('branch', 'opsPerSec');
    const bns = pick('baseline', 'nsPerOp');
    const cns = pick('branch', 'nsPerOp');
    const bcpu = pick('baseline', 'cpuNsPerOp');
    const ccpu = pick('branch', 'cpuNsPerOp');
    const delta = ((c.median - b.median) / b.median) * 100;
    const cpuDelta = ((ccpu.median - bcpu.median) / bcpu.median) * 100;
    const fmtOps = (s) =>
      `${Math.round(s.median).toLocaleString('en-US')} [${Math.round(s.min).toLocaleString('en-US')}–${Math.round(s.max).toLocaleString('en-US')}]`;
    const fmtNs = (s) => `${s.median.toFixed(1)} [${s.min.toFixed(1)}–${s.max.toFixed(1)}]`;
    console.log(
      `| ${name} | ${fmtOps(b)} | ${fmtOps(c)} | ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}% | ${fmtNs(bns)} | ${fmtNs(cns)} | ${fmtNs(bcpu)} | ${fmtNs(ccpu)} | ${cpuDelta >= 0 ? '+' : ''}${cpuDelta.toFixed(1)}% |`,
    );
  }
  const bCounts = results.baseline[0].counts;
  const cCounts = results.branch[0].counts;
  console.log('\nDeterministic counts (baseline → branch):');
  console.log('```json');
  console.log('baseline:', JSON.stringify(bCounts));
  console.log('branch:  ', JSON.stringify(cCounts));
  console.log('```');
}
