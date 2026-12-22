import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { getGitWorktree } from '@poppinss/utils';
import { describe, expect, it } from 'vitest';

import { detectGitWorktree } from '../src/worktree.js';

const exec = promisify(execFile);

async function makeFakeWorktree(options: { relative?: boolean; name?: string } = {}) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'sail-worktree-')));
  const name = options.name ?? 'Feature Login';
  const main = join(root, 'main');
  const wt = join(root, name);
  const gitDir = join(main, '.git', 'worktrees', name);
  const dotGit = join(wt, '.git');
  await mkdir(gitDir, { recursive: true });
  await mkdir(wt, { recursive: true });
  const gitDirRef = options.relative ? `../main/.git/worktrees/${name}` : gitDir;
  await writeFile(dotGit, `gitdir: ${gitDirRef}\n`);
  await writeFile(join(gitDir, 'commondir'), '../..\n');
  const backPointer = options.relative ? `../../../../${name}/.git` : dotGit;
  await writeFile(join(gitDir, 'gitdir'), `${backPointer}\n`);
  return { root, main, wt, gitDir, dotGit };
}

describe('detectGitWorktree', () => {
  it('returns null outside a git repository', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'sail-nogit-')));
    expect(await detectGitWorktree(dir)).toBeNull();
  });

  it('returns null for the main checkout with a .git directory', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'sail-main-')));
    await mkdir(join(root, '.git'));
    expect(await detectGitWorktree(root)).toBeNull();
  });

  it('detects a linked worktree and any directory inside it', async () => {
    const { wt } = await makeFakeWorktree();
    const sub = join(wt, 'app', 'nested');
    await mkdir(sub, { recursive: true });
    const hash = createHash('sha256').update(wt).digest('hex').slice(0, 12);
    const expected = { name: 'Feature Login', slug: 'feature-login', hash, path: wt };
    expect(await detectGitWorktree(wt)).toEqual(expected);
    expect(await detectGitWorktree(sub)).toEqual(expected);
  });

  it('resolves relative gitdir and back-pointer paths', async () => {
    const { wt } = await makeFakeWorktree({ relative: true });
    expect(await detectGitWorktree(wt)).toMatchObject({
      name: 'Feature Login',
      slug: 'feature-login',
      path: wt,
    });
  });

  it('falls back to the worktree hash when the name has no slug', async () => {
    const { wt } = await makeFakeWorktree({ name: '!!!' });
    const hash = createHash('sha256').update(wt).digest('hex').slice(0, 12);
    expect(await detectGitWorktree(wt)).toMatchObject({
      name: '!!!',
      slug: `worktree-${hash}`,
    });
  });

  it('rejects submodule-style gitdirs without worktree metadata', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'sail-submodule-')));
    const main = join(root, 'main');
    const sub = join(main, 'sm');
    await mkdir(join(main, '.git', 'modules', 'sm'), { recursive: true });
    await mkdir(sub, { recursive: true });
    await writeFile(join(sub, '.git'), 'gitdir: ../.git/modules/sm\n');
    expect(await detectGitWorktree(sub)).toBeNull();
  });

  it('rejects broken, malformed and mismatched .git files', async () => {
    const { wt, gitDir, dotGit } = await makeFakeWorktree();
    await writeFile(dotGit, `gitdir: ${join(wt, 'missing')}\n`);
    expect(await detectGitWorktree(wt)).toBeNull();

    await writeFile(dotGit, 'not a gitdir pointer\n');
    expect(await detectGitWorktree(wt)).toBeNull();

    await writeFile(dotGit, `gitdir: ${gitDir}\n`);
    await writeFile(join(gitDir, 'gitdir'), `${join(wt, 'other', '.git')}\n`);
    expect(await detectGitWorktree(wt)).toBeNull();

    await writeFile(join(gitDir, 'gitdir'), `${dotGit}\n`);
    expect(await detectGitWorktree(wt)).not.toBeNull();
  });
});

describe('detectGitWorktree git parity', () => {
  it('matches getGitWorktree for main checkouts, linked worktrees and subdirectories', async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'sail-realwt-')));
    const main = join(root, 'main');
    await mkdir(main);
    const git = (...args: string[]) => exec('git', args, { cwd: main });
    await git('init', '-q');
    await git(
      '-c',
      'user.email=t@t',
      '-c',
      'user.name=t',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'x',
    );
    const wt = join(root, 'Feature Login');
    await git('worktree', 'add', '-q', '-b', 'feature-login', wt);
    const nested = join(wt, 'app', 'nested');
    await mkdir(nested, { recursive: true });

    for (const dir of [main, wt, nested]) {
      expect(await detectGitWorktree(dir)).toEqual(await getGitWorktree(dir));
    }
    expect(await detectGitWorktree(nested)).toMatchObject({
      name: 'Feature Login',
      slug: 'feature-login',
      path: wt,
    });

    const separate = join(root, 'separate');
    const separateGitDir = join(root, 'separate.git');
    await exec('git', ['init', '-q', `--separate-git-dir=${separateGitDir}`, separate]);
    expect(await detectGitWorktree(separate)).toBeNull();
    expect(await detectGitWorktree(separate)).toEqual(await getGitWorktree(separate));
  });
});
