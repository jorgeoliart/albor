import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { LocalFile, LocalFileList, VerifyResult } from '../src/types';

const EXTENSIONS = /\.(md5|tar|zip|apk|img|xz|lz4)$/i;
/** Samsung añade al final del .tar.md5 una línea «<md5>  <nombre>.tar». */
const MD5_TRAILER = /([0-9a-f]{32}) [ *][^\r\n\0]{1,255}\r?\n?$/i;
const TRAILER_WINDOW = 512;

export class FileCheckError extends Error {}

export class FirmwareFolder {
  private busy = false;

  constructor(readonly dir: string) {}

  async list(): Promise<LocalFileList> {
    await fs.mkdir(this.dir, { recursive: true });
    const entries = await fs.readdir(this.dir, { withFileTypes: true });
    const files: LocalFile[] = [];
    for (const entry of entries) {
      // isFile() descarta carpetas y enlaces simbólicos.
      if (!entry.isFile() || !EXTENSIONS.test(entry.name)) continue;
      const { size } = await fs.stat(path.join(this.dir, entry.name));
      files.push({ name: entry.name, sizeBytes: size });
    }
    files.sort((a, b) => a.name.localeCompare(b.name));
    const disk = await fs.statfs(this.dir);
    return { dir: this.dir, freeBytes: disk.bavail * disk.bsize, files };
  }

  /** Solo acepta nombres que estén en la lista: no se pueden pedir otras rutas de la PC. */
  async verify(name: string): Promise<VerifyResult> {
    const file = (await this.list()).files.find((f) => f.name === name);
    if (!file) throw new FileCheckError('Ese archivo ya no está en la carpeta firmware.');
    if (this.busy) throw new FileCheckError('Ya hay una verificación en curso. Espera a que termine.');
    this.busy = true;
    try {
      return await hashFile(path.join(this.dir, name), file.sizeBytes);
    } finally {
      this.busy = false;
    }
  }
}

async function hashFile(fullPath: string, size: number): Promise<VerifyResult> {
  const embedded = /\.md5$/i.test(fullPath) ? await readTrailer(fullPath, size) : null;
  const sha256 = createHash('sha256');
  const md5 = embedded ? createHash('md5') : null;
  const bodyEnd = size - (embedded?.length ?? 0);
  let offset = 0;
  for await (const chunk of createReadStream(fullPath, { highWaterMark: 4 * 1024 * 1024 })) {
    const data = chunk as Buffer;
    sha256.update(data);
    if (md5 && offset < bodyEnd) md5.update(data.subarray(0, bodyEnd - offset));
    offset += data.length;
  }
  if (offset !== size) {
    throw new FileCheckError('El archivo cambió durante la lectura. Espera a que termine la descarga.');
  }
  return {
    sha256: sha256.digest('hex'),
    samsungMd5:
      md5 && embedded
        ? md5.digest('hex') === embedded.md5
          ? 'ok'
          : 'mismatch'
        : /\.md5$/i.test(fullPath)
          ? 'missing'
          : 'not_applicable',
  };
}

async function readTrailer(
  fullPath: string,
  size: number,
): Promise<{ md5: string; length: number } | null> {
  const handle = await fs.open(fullPath, 'r');
  try {
    const length = Math.min(TRAILER_WINDOW, size);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    const match = buffer.toString('latin1').match(MD5_TRAILER);
    return match ? { md5: match[1].toLowerCase(), length: match[0].length } : null;
  } finally {
    await handle.close();
  }
}
