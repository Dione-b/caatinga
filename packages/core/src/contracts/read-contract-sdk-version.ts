import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CaatingaConfig } from "../config/config.schema.js";

const SOROBAN_SDK_DEPENDENCY_PATTERN =
  /^\s*soroban-sdk\s*=\s*(?:\{[^}]*version\s*=\s*"([^"]+)"|"([^"]+)")/m;
/** `soroban-sdk = { workspace = true }` or `soroban-sdk.workspace = true`. */
const SOROBAN_SDK_WORKSPACE_PATTERN =
  /^\s*soroban-sdk\s*(?:=\s*\{[^}]*\bworkspace\s*=\s*true|\.workspace\s*=\s*true)/m;
const WORKSPACE_HEADER_PATTERN = /^\s*\[workspace\]\s*$/m;

export type ContractSdkVersion = {
  contract: string;
  sorobanSdk?: string;
  cargoPath: string;
};

export async function readContractSorobanSdkVersions(
  config: CaatingaConfig,
  cwd = process.cwd()
): Promise<ContractSdkVersion[]> {
  const versions: ContractSdkVersion[] = [];

  for (const [contract, contractConfig] of Object.entries(config.contracts)) {
    const cargoPath = path.resolve(cwd, contractConfig.path, "Cargo.toml");
    let sorobanSdk: string | undefined;

    try {
      const cargoToml = await readFile(cargoPath, "utf8");
      const match = cargoToml.match(SOROBAN_SDK_DEPENDENCY_PATTERN);
      sorobanSdk = match?.[1] ?? match?.[2];
      if (!sorobanSdk && SOROBAN_SDK_WORKSPACE_PATTERN.test(cargoToml)) {
        sorobanSdk = await readWorkspaceSorobanSdkVersion(path.dirname(cargoPath));
      }
    } catch {
      sorobanSdk = undefined;
    }

    versions.push({
      contract,
      sorobanSdk,
      cargoPath: path.relative(cwd, cargoPath),
    });
  }

  return versions;
}

/**
 * Resolves a version inherited with `workspace = true` the way Cargo does: the
 * nearest `Cargo.toml` at or above the crate that has a `[workspace]` table, and
 * its `[workspace.dependencies]` entry for `soroban-sdk`.
 */
async function readWorkspaceSorobanSdkVersion(crateDir: string): Promise<string | undefined> {
  let dir = crateDir;
  for (;;) {
    const cargoToml = await readFile(path.join(dir, "Cargo.toml"), "utf8").catch(() => undefined);
    if (cargoToml !== undefined && WORKSPACE_HEADER_PATTERN.test(cargoToml)) {
      return findWorkspaceSorobanSdkVersion(cargoToml);
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return undefined;
    }
    dir = parent;
  }
}

function tomlTableBody(cargoToml: string, header: string): string | undefined {
  const lines = cargoToml.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === header);
  if (start === -1) {
    return undefined;
  }
  const end = lines.findIndex((line, index) => index > start && line.trim().startsWith("["));
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}

function findWorkspaceSorobanSdkVersion(cargoToml: string): string | undefined {
  const ownTable = tomlTableBody(cargoToml, "[workspace.dependencies.soroban-sdk]");
  if (ownTable !== undefined) {
    return ownTable.match(/^\s*version\s*=\s*"([^"]+)"/m)?.[1];
  }
  const dependencies = tomlTableBody(cargoToml, "[workspace.dependencies]");
  const match = dependencies?.match(SOROBAN_SDK_DEPENDENCY_PATTERN);
  return match?.[1] ?? match?.[2];
}
