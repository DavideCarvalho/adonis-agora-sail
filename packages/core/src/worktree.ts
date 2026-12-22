import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { GitWorktree } from '@poppinss/utils';
import string from '@poppinss/utils/string';

async function statOrNull(path: string) {
  try {
    return await stat(path);
  } catch {
    return null;
  }
}

async function findGitEntry(
  start: string,
): Promise<{ root: string; dotGitPath: string; isDirectory: boolean } | null> {
  let current = start;
  for (;;) {
    const dotGitPath = join(current, '.git');
    const info = await statOrNull(dotGitPath);
    if (info) {
      return { root: current, dotGitPath, isDirectory: info.isDirectory() };
    }
    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

async function readGitDir(dotGitPath: string): Promise<string | null> {
  let content: string;
  try {
    content = await readFile(dotGitPath, 'utf8');
  } catch {
    return null;
  }
  const line = content.trim();
  if (!line.startsWith('gitdir:')) {
    return null;
  }
  const target = line.slice('gitdir:'.length).trim();
  if (target.length === 0) {
    return null;
  }
  return resolve(dirname(dotGitPath), target);
}

async function isLinkedWorktree(dotGitPath: string, gitDirPath: string): Promise<boolean> {
  const [commonDir, backPointer, dotGitReal] = await Promise.all([
    statOrNull(join(gitDirPath, 'commondir')),
    readFile(join(gitDirPath, 'gitdir'), 'utf8').then(
      (value) => value.trim(),
      () => null,
    ),
    realpath(dotGitPath).catch(() => null),
  ]);
  if (!commonDir?.isFile() || backPointer === null || dotGitReal === null) {
    return false;
  }
  const pointerReal = await realpath(resolve(gitDirPath, backPointer)).catch(() => null);
  return pointerReal !== null && pointerReal === dotGitReal;
}

/**
 * Detects whether `cwd` lives inside a linked git worktree by reading the
 * `.git` entry and its worktree metadata files directly, instead of spawning
 * `git worktree list`. Returns null for the main checkout, submodules,
 * separate-git-dir repositories and directories outside a repository.
 */
export async function detectGitWorktree(cwd: string): Promise<GitWorktree | null> {
  try {
    const resolvedCwd = await realpath(cwd);
    const entry = await findGitEntry(resolvedCwd);
    if (!entry || entry.isDirectory) {
      return null;
    }
    const gitDirPath = await readGitDir(entry.dotGitPath);
    if (gitDirPath === null || !(await isLinkedWorktree(entry.dotGitPath, gitDirPath))) {
      return null;
    }
    const name = basename(entry.root);
    const hash = createHash('sha256').update(entry.root).digest('hex').slice(0, 12);
    return {
      name,
      hash,
      path: entry.root,
      slug: string.slug(name, { lower: true, strict: true }) || `worktree-${hash}`,
    };
  } catch {
    return null;
  }
}
