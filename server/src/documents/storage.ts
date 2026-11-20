/**
 * ============================================================
 * FILE: server/src/documents/storage.ts
 * PURPOSE: Saves, locates and removes the stored document files.
 * USED BY: the upload service and the download route.
 * HOW IT WORKS (plain English): files go in one private folder (UPLOAD_DIR from ".env",
 *   measured from the project root) under random names such as "9f2c…e1.pdf". Before a file is
 *   ever opened, its stored name must match a strict pattern, so a bad value can never point
 *   outside that folder. Files are created with "wx", which refuses to overwrite anything.
 * RELATED REQUIREMENT: Section 5.1 (private storage); Section 5.5 (data protection, Act 843)
 * ============================================================
 */

import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env';

// ------------------------------------------------------------
// SECTION 1: Where the files live
// ------------------------------------------------------------
// This file is server/src/documents/, so three steps up is the project root (the same
// trick env.ts uses to find ".env").
const PROJECT_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** The private upload folder as a full path. */
export const UPLOAD_ROOT = path.resolve(PROJECT_ROOT, env.UPLOAD_DIR);

const STORED_NAME_PATTERN = /^[a-f0-9]{32}\.(pdf|jpg|png)$/;

// ------------------------------------------------------------
// SECTION 2: Save, find, remove
// ------------------------------------------------------------

/**
 * SEED ONLY: saves a demo file under a name we choose (taken from its contents).
 * The name must still match our strict pattern. Writing the same file twice is harmless.
 */
export async function saveSeedFile(storedName: string, buffer: Buffer): Promise<void> {
  const target = storedFilePath(storedName);
  await mkdir(UPLOAD_ROOT, { recursive: true });
  await writeFile(target, buffer, { mode: 0o600 });
}

/** Takes the file's bytes and ending; saves it under a random name and returns that name. */
export async function saveFile(buffer: Buffer, extension: string): Promise<string> {
  const storedName = `${randomBytes(16).toString('hex')}.${extension}`;
  await mkdir(UPLOAD_ROOT, { recursive: true });
  await writeFile(path.join(UPLOAD_ROOT, storedName), buffer, { flag: 'wx', mode: 0o600 });
  return storedName;
}

/** Takes a stored name; returns the full path, or throws if the name is not one we could have made. */
export function storedFilePath(storedName: string): string {
  if (!STORED_NAME_PATTERN.test(storedName)) throw new Error('Unsafe stored file name.');
  return path.join(UPLOAD_ROOT, storedName);
}

/** Removes a stored file; used when the database write failed. Never throws. */
export async function removeStoredFile(storedName: string): Promise<void> {
  try {
    await unlink(storedFilePath(storedName));
  } catch {
    // Already gone or never written: nothing to clean up.
  }
}
