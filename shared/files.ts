import { randomUUID } from 'node:crypto';
import { lstat, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export async function statIfExists(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

// The repository root is trusted. Every component below it must be a real directory or regular file.
export async function safePath(root: string, relative: string, options: { createParents?: boolean; directory?: boolean } = {}) {
  const parts = relative.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[\\:\0]/.test(part))) throw new Error('Invalid file path.');
  let path = root;
  for (const [index, part] of parts.entries()) {
    path = join(path, part);
    const needsDirectory = index < parts.length - 1 || options.directory;
    let info = await statIfExists(path);
    if (!info && needsDirectory && options.createParents) {
      await mkdir(path, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error;
      });
      info = await lstat(path);
    }
    if (info && (needsDirectory ? !info.isDirectory() : !info.isFile())) {
      throw new Error(`Unsafe path: ${parts.slice(0, index + 1).join('/')}`);
    }
  }
  return path;
}

export async function atomicWrite(path: string, contents: string | Uint8Array, mode = 0o644) {
  const temporary = join(dirname(path), `.write-${randomUUID()}`);
  try {
    await writeFile(temporary, contents, { flag: 'wx', mode: mode & 0o777 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}
