import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GitWorktree } from '@poppinss/utils';

import { readPackageJsonRaw } from './package_json.js';
import { computeWorktreePortOffset } from './ports.js';
import type { SailContext } from './types.js';
import { detectGitWorktree } from './worktree.js';

export const COMPOSE_FILE_NAME = 'compose.yml';

/**
 * Sanitizes a string into a valid docker compose project name:
 * lowercase alphanumerics, `-` and `_`, starting with an alphanumeric.
 */
export function sanitizeProjectName(value: string): string {
  const sanitized = value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[_-]+/, '')
    .replace(/-+$/, '');
  return sanitized || 'app';
}

/**
 * Builds a {@link SailContext} from already-resolved inputs. Pure — the
 * IO-bound resolution lives in {@link resolveSailContext} so this part
 * stays trivially testable.
 */
export function buildSailContext(
  appRootPath: string,
  appName: string,
  worktree: GitWorktree | null,
): SailContext {
  const baseName = sanitizeProjectName(appName);
  return {
    appName: baseName,
    projectName: worktree ? sanitizeProjectName(`${baseName}-${worktree.slug}`) : baseName,
    worktree,
    portOffset: worktree ? computeWorktreePortOffset(worktree.name) : 0,
    composeFilePath: join(appRootPath, COMPOSE_FILE_NAME),
  };
}

function packageAppName(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  try {
    const pkg = JSON.parse(raw);
    if (typeof pkg.name === 'string' && pkg.name.length > 0) {
      return pkg.name.split('/').at(-1) ?? null;
    }
  } catch {
    // unparseable package.json — keep the directory name
  }
  return null;
}

/**
 * Internal variant of {@link resolveSailContext} that awaits a shared
 * `package.json` read instead of reading the file again.
 */
export async function resolveSailContextWithPackage(
  appRoot: URL,
  pkgRawPromise: Promise<string | null>,
): Promise<SailContext> {
  const appRootPath = fileURLToPath(appRoot);

  const [pkgRaw, worktree] = await Promise.all([pkgRawPromise, detectGitWorktree(appRootPath)]);
  const appName = packageAppName(pkgRaw) ?? appRootPath.split('/').filter(Boolean).at(-1) ?? 'app';
  return buildSailContext(appRootPath, appName, worktree);
}

/**
 * Resolves the sail context for an application root: reads the app name from
 * package.json (falling back to the directory name) and detects whether the
 * root lives inside a linked git worktree. The worktree drives both the
 * compose project name (isolated containers/volumes per worktree) and the
 * deterministic port offset.
 */
export async function resolveSailContext(appRoot: URL): Promise<SailContext> {
  return resolveSailContextWithPackage(appRoot, readPackageJsonRaw(fileURLToPath(appRoot)));
}
