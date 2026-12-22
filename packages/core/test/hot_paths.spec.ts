import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SailInfo from '../commands/sail_info.js';
import { scanAppConfig } from '../src/app_scan.js';
import { syncSailLocalEnvs } from '../src/dotenv.js';
import { resolveStackInfo } from '../src/info.js';
import { detectVarlock } from '../src/varlock.js';
import { createTestApp } from './helpers/ace.js';

const io = vi.hoisted(() => ({ reads: [] as string[], writes: [] as string[] }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    readFile: ((...args: unknown[]) => {
      io.reads.push(String(args[0]));
      return (actual.readFile as (...a: unknown[]) => Promise<unknown>)(...args);
    }) as typeof actual.readFile,
    writeFile: ((...args: unknown[]) => {
      io.writes.push(String(args[0]));
      return (actual.writeFile as (...a: unknown[]) => Promise<unknown>)(...args);
    }) as typeof actual.writeFile,
  };
});

beforeEach(() => {
  io.reads.length = 0;
  io.writes.length = 0;
});

async function makeApp(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'sail-hot-'));
  for (const [name, contents] of Object.entries(files)) {
    const target = join(dir, name);
    await mkdir(join(target, '..'), { recursive: true });
    await writeFile(target, contents, 'utf8');
  }
  io.reads.length = 0;
  io.writes.length = 0;
  return dir;
}

const packageJson = JSON.stringify({
  name: '@scope/shop',
  dependencies: { pg: '^8.0.0' },
  sail: { exclude: ['mailpit'], objectStorage: 'minio' },
});

describe('shared package.json reads', () => {
  it('scanAppConfig reads package.json once and keeps dependencies + sail config', async () => {
    const dir = await makeApp({
      'package.json': packageJson,
      'start/env.ts': `export default { DB_HOST: Env.schema.string(), SESSION_STORE: Env.schema.string() }`,
      'config/database.ts': `{ client: 'pg', host: env.get('DB_HOST') }`,
      'database/migrations/0001_init.ts': `create table users (id int)`,
    });
    const scan = await scanAppConfig(pathToFileURL(`${dir}/`));
    expect(scan.services).toEqual(['postgres', 'minio']);
    expect(scan.config).toEqual({ exclude: ['mailpit'], images: {}, objectStorage: 'minio' });
    expect(scan.declaredEnvKeys).toEqual(['DB_HOST', 'SESSION_STORE']);
    expect(scan.missingEnvKeys).toEqual([]);
    const pkgReads = io.reads.filter((path) => path.endsWith('package.json'));
    expect(pkgReads).toHaveLength(1);
  });

  it('resolveStackInfo shares one package.json read between context and scan', async () => {
    const dir = await makeApp({
      'package.json': packageJson,
      'compose.yml': `services:\n  postgres:\n    image: postgres:17\n`,
      'config/database.ts': `{ client: 'pg' }`,
    });
    const result = await resolveStackInfo(pathToFileURL(`${dir}/`));
    expect(result.context.appName).toBe('shop');
    expect(result.services).toEqual(['postgres']);
    expect(result.scan.services).toContain('postgres');
    const pkgReads = io.reads.filter((path) => path.endsWith('package.json'));
    expect(pkgReads).toHaveLength(1);
    expect(io.reads.filter((path) => path.endsWith('compose.yml'))).toHaveLength(1);
  });

  it('falls back to the scan when compose.yml is missing or unparseable', async () => {
    const dir = await makeApp({
      'package.json': packageJson,
      'config/database.ts': `{ client: 'pg' }`,
    });
    const missing = await resolveStackInfo(pathToFileURL(`${dir}/`));
    expect(missing.services).toEqual(missing.scan.services);
  });

  it('sail:info reads package.json once across context, scan and varlock', async () => {
    const { kernel, path } = await createTestApp({
      'compose.yml': `services:\n  postgres:\n    image: postgres:17\n`,
      'package.json': packageJson,
      '.env.schema': `# ---\nDB_PORT=5432\n`,
    });
    await mkdir(join(path, 'config'));
    await writeFile(join(path, 'config', 'database.ts'), `{ client: 'pg' }`, 'utf8');
    io.reads.length = 0;
    const command = await kernel.create(SailInfo, ['--json']);
    await command.exec();
    expect(command.exitCode).toBe(0);
    const pkgReads = io.reads.filter((path) => path.endsWith('package.json'));
    expect(pkgReads).toHaveLength(1);
    expect(io.reads.filter((path) => path.endsWith('.env.schema'))).toHaveLength(1);
    expect(io.reads.filter((path) => path.endsWith('compose.yml'))).toHaveLength(1);
  });

  it('handles a malformed package.json without throwing or adding problems', async () => {
    const dir = await makeApp({
      'package.json': `{ not json`,
      'config/database.ts': `{ client: 'pg' }`,
    });
    const scan = await scanAppConfig(pathToFileURL(`${dir}/`));
    expect(scan.services).toEqual(['postgres']);
    expect(scan.config).toEqual({ exclude: [], images: {} });
    expect(scan.notes.join('\n')).not.toContain('package.json');
    expect(await detectVarlock(pathToFileURL(`${dir}/`))).toMatchObject({
      inUse: false,
      via: null,
    });
  });
});

describe('syncSailLocalEnvs writes', () => {
  it('writes the changed files in .gitignore, .env.local, .env.test.local order', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sail-hot-sync-'));
    await writeFile(join(dir, '.gitignore'), '.env.local\n', 'utf8');
    io.reads.length = 0;
    io.writes.length = 0;
    const result = await syncSailLocalEnvs(dir, { DB_PORT: '5555' });
    expect(result.files).toEqual([
      { file: '.env.local', action: 'created' },
      { file: '.env.test.local', action: 'created' },
    ]);
    expect(io.reads.map((path) => path.slice(dir.length + 1)).sort()).toEqual([
      '.env.local',
      '.env.test.local',
      '.gitignore',
    ]);
    expect(io.writes.map((path) => path.slice(dir.length + 1))).toEqual([
      '.gitignore',
      '.env.local',
      '.env.test.local',
    ]);
  });
});

describe('lazy DockerCompose import', () => {
  it('command.docker() still resolves and caches the real DockerCompose', async () => {
    const { kernel } = await createTestApp({
      'compose.yml': `services:\n  postgres:\n    image: postgres:17\n`,
    });
    const command = await kernel.create(SailInfo, ['--json']);
    const first = await command.docker();
    const second = await command.docker();
    expect(first.constructor.name).toBe('DockerCompose');
    expect(second).toBe(first);
  });
});
