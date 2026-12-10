import { Command } from "commander";
import {
  CaatingaError,
  CaatingaErrorCode,
  formatNetworkOrigin,
  getFailedPostDeployHook,
  loadConfig,
  resolveNetwork,
  runPostDeployHooks,
} from "@caatinga/core";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { confirmMainnetOperation } from "../utils/mainnet-guardrails.js";
import { hasPostDeployHooks, wireRecoveryCommand } from "../utils/post-deploy-hooks.js";

export function registerWireCommand(program: Command): void {
  program
    .command("wire")
    .description("Run configured post-deploy contract wiring hooks")
    .option("-n, --network <network>", "Configured network name")
    .requiredOption(
      "-s, --source <source>",
      "Stellar CLI identity alias that can sign (for example deployer)"
    )
    .option(
      "--from <hook>",
      "Resume at this hook (contract.method or 1-based position), skipping the ones before it"
    )
    .option("-y, --yes", "Automatically confirm mainnet transactions without interactive prompt")
    .action((options: { network?: string; source: string; from?: string; yes?: boolean }) =>
      runCliAction(async () => {
        const config = await loadConfig();
        const network = resolveNetwork(config, options.network);
        const { name: networkName, config: networkConfig } = network;

        logger.info(`Network: ${formatNetworkOrigin(network)}`);

        if (!hasPostDeployHooks(config)) {
          // A selector with nothing to select is an error; plain `ctg wire` stays a no-op.
          if (options.from !== undefined) {
            throw new CaatingaError(
              `--from "${options.from}" does not match any post-deploy hook.`,
              CaatingaErrorCode.WIRE_FROM_NOT_FOUND,
              "No postDeploy or postDeployRead hooks are configured in caatinga.config.ts."
            );
          }
          logger.info("No postDeploy or postDeployRead hooks configured in caatinga.config.ts.");
          return;
        }

        await confirmMainnetOperation({
          operation: "wire",
          networkName,
          networkConfig,
          source: options.source,
          yes: options.yes,
        });

        let results;
        try {
          results = await runPostDeployHooks({
            config,
            networkName: options.network,
            source: options.source,
            from: options.from,
            onTransientHookRetry: ({ hook, attempt, maxAttempts, delayMs }) => {
              logger.warn(
                `Post-deploy hook ${hook.contract}.${hook.method} hit a transient post-deploy error (attempt ${attempt}/${maxAttempts}). Retrying in ${Math.round(delayMs / 1000)}s...`
              );
            },
          });
        } catch (error) {
          const failed = getFailedPostDeployHook(error);
          if (failed) {
            const applied = failed.appliedInRun === 1 ? "1 hook" : `${failed.appliedInRun} hooks`;
            logger.warn(
              `Wiring stopped at hook ${failed.position} (${failed.contract}.${failed.method}); ${applied} before it applied in this run.`
            );
            logger.info("Fix the cause, then resume from the failed hook:");
            logger.info(`  ${wireRecoveryCommand(error, networkName, options.source)}`);
          }
          throw error;
        }

        logger.success("Wire complete");
        for (const hook of results) {
          logger.info(`  ${hook.contract}.${hook.method}`);
        }
      })
    );
}
