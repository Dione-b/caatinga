import { existsSync } from "node:fs";
import path from "node:path";
import { Command } from "commander";
import {
  buildContract,
  buildWorkspace,
  CaatingaError,
  CaatingaErrorCode,
  loadConfig,
  type CaatingaConfig,
} from "@caatinga/core";
import { CURRENT_RUST_WASM_TARGET } from "@caatinga/core/runtime/requirements";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { npxCli } from "../utils/cli-name.js";
import { formatElapsed } from "../utils/format-elapsed.js";
import { evaluateDeployCoverage } from "./doctor-deploy-coverage.js";

export function registerBuildCommand(program: Command): void {
  program
    .command("build")
    .description("Build one or all configured Soroban contracts")
    .argument("[contract]", "Contract name (builds all if omitted)")
    .action((contractName: string | undefined) =>
      runCliAction(async () => {
        const config = await loadConfig();

        if (config.buildRoot && !contractName) {
          const startedAt = Date.now();
          logger.muted(`Building workspace ${config.buildRoot}${firstBuildNote(config)}`);
          const result = await buildWorkspace({ config });
          logger.success(
            `Workspace built: ${result.buildPath} (${formatElapsed(Date.now() - startedAt)})`
          );
          for (const contract of result.contracts) {
            logger.info(`  ${contract.name}: ${contract.config.wasm}`);
          }
        } else {
          const contractNames = contractName ? [contractName] : Object.keys(config.contracts);

          for (const [index, name] of contractNames.entries()) {
            const step = contractNames.length > 1 ? `[${index + 1}/${contractNames.length}] ` : "";
            const startedAt = Date.now();
            logger.muted(`${step}Building ${name}${firstBuildNote(config, name)}`);
            const result = await buildContract({
              config,
              contractName: name,
            });

            logger.success(
              `Contract built: ${result.contract.name} (${formatElapsed(Date.now() - startedAt)})`
            );
            logger.info(`  WASM: ${result.contract.config.wasm}`);
          }
        }

        await warnIfDefaultNetworkNeedsDeploy(config);
      })
    );
}

/**
 * While Cargo compiles, `stellar contract build` prints nothing through Caatinga, and a
 * first build can take minutes. When no WASM is on disk yet, say so up front, so a
 * silent terminal does not look like a hang.
 */
function firstBuildNote(config: CaatingaConfig, contractName?: string): string {
  const names = contractName ? [contractName] : Object.keys(config.contracts);
  const firstBuild = names.some((name) => {
    const contract = config.contracts[name];
    return contract !== undefined && !hasBuiltWasm(contract);
  });
  return firstBuild ? "… first build compiles dependencies and can take a few minutes" : "…";
}

/** Looks where Cargo writes the WASM too, since `wasm` can point to an outdated target path. */
function hasBuiltWasm(contract: CaatingaConfig["contracts"][string]): boolean {
  const targetDir = process.env.CARGO_TARGET_DIR ?? path.join(contract.path, "target");
  const cargoOutput = path.join(
    targetDir,
    CURRENT_RUST_WASM_TARGET,
    "release",
    path.basename(contract.wasm)
  );
  return existsSync(contract.wasm) || existsSync(cargoOutput);
}

async function warnIfDefaultNetworkNeedsDeploy(config: CaatingaConfig): Promise<void> {
  let missingDeployCommands: string[];

  try {
    const coverage = await evaluateDeployCoverage({ networkName: config.defaultNetwork });
    if (coverage.complete) {
      return;
    }

    missingDeployCommands = coverage.lines
      .filter((line) => !line.ok)
      .map((line) => line.fix?.replace(/^Run: /, ""))
      .filter((fix): fix is string => Boolean(fix));
  } catch (error) {
    if (!(error instanceof CaatingaError) || error.code !== CaatingaErrorCode.ARTIFACT_NOT_FOUND) {
      throw error;
    }

    missingDeployCommands = Object.keys(config.contracts).map(
      (name) => `${npxCli(`deploy ${name} --network ${config.defaultNetwork} --source <identity>`)}`
    );
  }

  if (missingDeployCommands.length === 0) {
    return;
  }

  logger.warn("");
  for (const command of missingDeployCommands) {
    logger.warn(`Next: ${command}`);
  }
  if (config.frontend) {
    logger.warn(
      "The frontend needs contractId in caatinga.artifacts.json; build alone is not enough."
    );
  }
}
