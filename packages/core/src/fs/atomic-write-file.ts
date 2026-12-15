import { randomBytes } from "node:crypto";
import { constants } from "node:fs";
import {
  access,
  chmod,
  readlink,
  realpath,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

type WriteTarget = {
  path: string;
  mode?: number;
};

async function readDanglingLink(filePath: string): Promise<string | undefined> {
  try {
    const link = await readlink(filePath);
    // Keep symlink/.. components intact until the filesystem resolves the parent.
    return path.isAbsolute(link) ? link : path.dirname(filePath) + path.sep + link;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EINVAL") {
      return undefined;
    }
    throw error;
  }
}

async function resolveWriteTarget(filePath: string): Promise<WriteTarget> {
  try {
    const resolved = await realpath(filePath);
    const { mode } = await stat(resolved);
    await access(resolved, constants.W_OK);
    return { path: resolved, mode: mode & 0o777 };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
    const linkTarget = await readDanglingLink(filePath);
    return linkTarget === undefined ? { path: filePath } : resolveWriteTarget(linkTarget);
  }
}

export async function atomicWriteFile(filePath: string, data: string): Promise<void> {
  const target = await resolveWriteTarget(filePath);
  const tmpPath = `${target.path}.${randomBytes(4).toString("hex")}.tmp`;

  try {
    await writeFile(tmpPath, data, { encoding: "utf8", mode: target.mode });
    if (target.mode !== undefined) {
      await chmod(tmpPath, target.mode);
    }
    await rename(tmpPath, target.path);
  } catch (error) {
    await unlink(tmpPath).catch(() => undefined);
    throw error;
  }
}
