import { access } from "node:fs/promises";
import path from "node:path";
import { logger } from "./logger.js";

type GeneratedBinding = {
  bufferDependency?: { packageJsonPath: string; added: boolean };
};

/** Lockfile name → command that brings it in line with an edited `package.json`. */
const LOCKFILE_UPDATE_COMMANDS: ReadonlyArray<readonly [lockfile: string, command: string]> = [
  ["pnpm-lock.yaml", "pnpm install --lockfile-only"],
  ["package-lock.json", "npm install --package-lock-only"],
  ["npm-shrinkwrap.json", "npm install --package-lock-only"],
  ["bun.lock", "bun install --lockfile-only"],
  ["bun.lockb", "bun install --lockfile-only"],
  ["yarn.lock", "yarn install"],
];

/**
 * Command that updates the lockfile governing `packageJsonPath`: the nearest lockfile at or
 * above it, since a workspace keeps one at its root. `undefined` when there is none.
 */
async function findLockfileUpdateCommand(packageJsonPath: string): Promise<string | undefined> {
  let dir = path.dirname(path.resolve(packageJsonPath));

  while (true) {
    for (const [lockfile, command] of LOCKFILE_UPDATE_COMMANDS) {
      try {
        await access(path.join(dir, lockfile));
        return command;
      } catch {
        // not this one
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return undefined;
    }
    dir = parent;
  }
}

/**
 * Tells the user that bindings generation added `buffer` to their `package.json`, and how
 * to update the lockfile. Without that, a frozen install (`npm ci`,
 * `pnpm install --frozen-lockfile`) fails on the next CI run (#447).
 */
export async function printBufferDependencyNotice(
  results: readonly GeneratedBinding[]
): Promise<void> {
  const added = results.find((result) => result.bufferDependency?.added)?.bufferDependency;
  if (!added) {
    return;
  }

  const command = await findLockfileUpdateCommand(added.packageJsonPath);
  logger.info("");
  logger.warn(
    `Set "buffer" to ^6 in ${added.packageJsonPath} (backs the Buffer polyfill in the bindings).`
  );
  logger.warn(
    command
      ? `  The lockfile was not updated. Run \`${command}\` and commit both files, or a frozen install (CI) will fail.`
      : "  Run your package manager's install (e.g. npm install) before npm run dev."
  );
}
