import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Reads `package.json` as raw text, or null when it is missing/unreadable.
 * Internal helper so a single command can share one read between the context,
 * app scan and varlock detection.
 */
export async function readPackageJsonRaw(appRootPath: string): Promise<string | null> {
  try {
    return await readFile(join(appRootPath, 'package.json'), 'utf8');
  } catch {
    return null;
  }
}
