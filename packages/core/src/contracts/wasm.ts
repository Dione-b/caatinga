import { createHash } from "node:crypto";
import { access, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";
import {
  CURRENT_RUST_WASM_TARGET,
  LEGACY_RUST_WASM_TARGET,
  toCurrentWasmTargetPath,
} from "./wasm-targets.js";

// The target constants now live in the dependency-free `./wasm-targets.js` so
// constant-only consumers (notably the `@caatinga/core/runtime/requirements`
// entry point) do not pull this module's `node:crypto` / `node:fs/promises`
// imports into their bundle. Re-exported here so existing importers of
// `contracts/wasm.js` keep working unchanged.
export { CURRENT_RUST_WASM_TARGET, LEGACY_RUST_WASM_TARGET, toCurrentWasmTargetPath };

const MISSING_WASM_TARGET_HINT_SUBSTRINGS = [
  "not installed",
  "not found",
  "needs to be installed",
  "add the",
  "rustup target",
] as const;

/**
 * Heuristic: does this build failure mean the Rust wasm target is missing?
 * Matched against the merged message/hint/cause text, so it stays a single
 * definition shared by the single-contract and workspace build paths.
 *
 * The target name and the missing-target wording must be on the same line.
 * Stellar CLI echoes the cargo command (`--target=wasm32v1-none`) on every
 * build, so the name alone is always in the output; matching the wording
 * anywhere else turned an ordinary compile error such as
 * `cannot find value ... not found in this scope` into a missing-target error.
 */
export function isMissingRustWasmTargetError(error: unknown): boolean {
  if (!(error instanceof CaatingaError)) {
    return false;
  }

  const parts = [
    error.message,
    error.hint ?? "",
    error.cause === undefined ? "" : String(error.cause),
  ];
  const lines = parts.join("\n").toLowerCase().split(/\r?\n/);

  return lines.some(
    (line) =>
      line.includes(CURRENT_RUST_WASM_TARGET) &&
      MISSING_WASM_TARGET_HINT_SUBSTRINGS.some((needle) => line.includes(needle))
  );
}

export type ResolveWasmArtifactPathOptions = {
  sourcePath?: string;
};

function wasmNotFoundError(
  configuredWasmPath: string,
  options?: { migratedPath?: string }
): CaatingaError {
  const migratedPath = options?.migratedPath;
  const cargoTargetDir = process.env.CARGO_TARGET_DIR;
  const hintParts = ["Run ctg build before deploy or generate."];

  if (migratedPath !== undefined) {
    hintParts.push(
      `Soroban builds use the "${CURRENT_RUST_WASM_TARGET}" target.`,
      `Update wasm in caatinga.config.ts to "${toConfigRelativeWasmPath(migratedPath)}" or an equivalent path under target/${CURRENT_RUST_WASM_TARGET}/release/.`
    );
  }

  if (cargoTargetDir) {
    hintParts.push(
      `CARGO_TARGET_DIR is set to "${cargoTargetDir}"; the WASM may be under that directory instead of the configured path. Unset CARGO_TARGET_DIR or update wasm in caatinga.config.ts.`
    );
  }

  return new CaatingaError(
    `WASM output was not found at ${configuredWasmPath}.`,
    CaatingaErrorCode.ARTIFACT_NOT_FOUND,
    hintParts.join(" ")
  );
}

function toConfigRelativeWasmPath(absoluteWasmPath: string): string {
  const relative = path.relative(process.cwd(), absoluteWasmPath);
  return relative.startsWith("..") ? absoluteWasmPath : `./${relative.split(path.sep).join("/")}`;
}

function wasmFileName(configuredWasmPath: string): string {
  return path.basename(configuredWasmPath);
}

function buildAlternateWasmCandidates(
  configuredWasmPath: string,
  options?: ResolveWasmArtifactPathOptions
): string[] {
  const fileName = wasmFileName(configuredWasmPath);
  const candidates: string[] = [];
  const seen = new Set<string>();

  function addCandidate(candidate: string): void {
    const resolved = path.resolve(candidate);
    if (seen.has(resolved)) {
      return;
    }
    seen.add(resolved);
    candidates.push(resolved);
  }

  const cargoTargetDir = process.env.CARGO_TARGET_DIR;
  if (cargoTargetDir) {
    addCandidate(path.join(cargoTargetDir, CURRENT_RUST_WASM_TARGET, "release", fileName));
    addCandidate(path.join(cargoTargetDir, LEGACY_RUST_WASM_TARGET, "release", fileName));
  }

  if (options?.sourcePath) {
    addCandidate(
      path.join(options.sourcePath, "target", CURRENT_RUST_WASM_TARGET, "release", fileName)
    );
    addCandidate(
      path.join(options.sourcePath, "target", LEGACY_RUST_WASM_TARGET, "release", fileName)
    );
  }

  return candidates;
}

async function firstExistingPath(paths: string[]): Promise<string | undefined> {
  for (const candidate of paths) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      continue;
    }
  }

  return undefined;
}

export async function resolveWasmArtifactPath(
  configuredWasmPath: string,
  options?: ResolveWasmArtifactPathOptions
): Promise<string> {
  const resolvedConfiguredPath = path.resolve(configuredWasmPath);

  try {
    await access(resolvedConfiguredPath);
    return resolvedConfiguredPath;
  } catch {
    const currentTargetPath = toCurrentWasmTargetPath(resolvedConfiguredPath);
    if (currentTargetPath !== resolvedConfiguredPath) {
      const migratedPath = await firstExistingPath([currentTargetPath]);
      if (migratedPath) {
        return migratedPath;
      }
    }

    const alternatePath = await firstExistingPath(
      buildAlternateWasmCandidates(resolvedConfiguredPath, options)
    );
    if (alternatePath) {
      return alternatePath;
    }

    throw wasmNotFoundError(resolvedConfiguredPath, {
      migratedPath: currentTargetPath !== resolvedConfiguredPath ? currentTargetPath : undefined,
    });
  }
}

export async function assertWasmExists(wasmPath: string): Promise<void> {
  await resolveWasmArtifactPath(wasmPath);
}

export async function hashWasm(wasmPath: string): Promise<string> {
  const bytes = await readFile(wasmPath);
  return createHash("sha256").update(bytes).digest("hex");
}

const TEST_ONLY_DIRECTORIES = new Set(["test", "tests"]);
const TEST_ONLY_FILE_PATTERN = /^(?:tests?|.+_tests?)\.rs$/;

/**
 * Conventional homes of `#[cfg(test)]` code (`test.rs`, `tests.rs`, `*_test.rs`, `*_tests.rs`,
 * `test/`, `tests/`). They are not compiled into the WASM, so editing them does not make it
 * stale (#450).
 */
function isTestOnlySource(name: string, isDirectory: boolean): boolean {
  return isDirectory ? TEST_ONLY_DIRECTORIES.has(name) : TEST_ONLY_FILE_PATTERN.test(name);
}

async function getNewestMtimeInDirectory(directory: string): Promise<number | undefined> {
  try {
    await access(directory);
  } catch {
    return undefined;
  }

  let newest = 0;

  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const entryPath = path.join(dir, entry.name);
      if (isTestOnlySource(entry.name, entry.isDirectory())) {
        continue;
      }
      if (entry.isDirectory()) {
        await walk(entryPath);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const fileStat = await stat(entryPath);
      newest = Math.max(newest, fileStat.mtimeMs);
    }
  }

  await walk(directory);
  return newest > 0 ? newest : undefined;
}

/**
 * Best-effort: true when a file under `<contractPath>/src` is newer than the WASM. Test-only
 * files and directories are not counted.
 */
export async function isWasmOlderThanSources(input: {
  wasmPath: string;
  contractPath: string;
}): Promise<boolean> {
  const srcDir = path.join(input.contractPath, "src");
  const newestSourceMtime = await getNewestMtimeInDirectory(srcDir);
  if (newestSourceMtime === undefined) {
    return false;
  }

  let wasmStat;
  try {
    wasmStat = await stat(input.wasmPath);
  } catch {
    return false;
  }

  return wasmStat.mtimeMs < newestSourceMtime;
}

export function formatStaleWasmWarning(contractName: string): string {
  return (
    `WASM for "${contractName}" may be stale: contract sources under src/ are newer than the WASM file. ` +
    "Run `ctg build` before deploy."
  );
}

type BuildStamp = {
  wasmHash: string;
  buildFeatures: string[];
};

/** Sidecar written by `ctg build` next to the WASM, recording the build flags it was compiled with. */
export function buildStampPath(wasmPath: string): string {
  return `${wasmPath}.caatinga-build.json`;
}

/** Best-effort: the build already succeeded, so a stamp that cannot be written must not fail it. */
export async function writeBuildStamp(input: {
  wasmPath: string;
  buildFeatures: string[];
}): Promise<void> {
  try {
    const stamp: BuildStamp = {
      wasmHash: await hashWasm(input.wasmPath),
      buildFeatures: input.buildFeatures,
    };
    await writeFile(buildStampPath(input.wasmPath), `${JSON.stringify(stamp, null, 2)}\n`, "utf8");
  } catch {
    // Without a stamp, deploy only loses the buildFeatures comparison.
  }
}

/**
 * Best-effort: the `buildFeatures` the WASM was built with, when they differ from the configured
 * ones. Returns undefined when there is no stamp, or when the stamp belongs to another WASM
 * (rebuilt outside `ctg build`, e.g. a workspace build).
 */
export async function findBuildFeaturesMismatch(input: {
  wasmPath: string;
  wasmHash: string;
  buildFeatures: string[];
}): Promise<string[] | undefined> {
  let stamp: Partial<BuildStamp> | null;
  try {
    stamp = JSON.parse(await readFile(buildStampPath(input.wasmPath), "utf8")) as typeof stamp;
  } catch {
    return undefined;
  }

  if (stamp?.wasmHash !== input.wasmHash || !Array.isArray(stamp.buildFeatures)) {
    return undefined;
  }

  const same =
    stamp.buildFeatures.length === input.buildFeatures.length &&
    stamp.buildFeatures.every((arg, index) => arg === input.buildFeatures[index]);
  return same ? undefined : stamp.buildFeatures;
}

export function formatBuildFeaturesMismatchWarning(input: {
  contractName: string;
  builtWith: string[];
  configured: string[];
}): string {
  return (
    `WASM for "${input.contractName}" was built with buildFeatures ${JSON.stringify(input.builtWith)}, ` +
    `but caatinga.config.ts now sets ${JSON.stringify(input.configured)}. ` +
    `Run \`ctg build ${input.contractName}\` before deploy.`
  );
}
