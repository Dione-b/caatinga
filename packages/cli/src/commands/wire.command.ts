import { Command, Option } from "commander";
import {
  CaatingaError,
  CaatingaErrorCode,
  assertPostDeployFrom,
  formatNetworkOrigin,
  getFailedPostDeployHook,
  listPostDeployHooksFor,
  loadConfig,
  resolveNetwork,
  runPostDeployHooks,
} from "@caatinga/core";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { confirmMainnetOperation } from "../utils/mainnet-guardrails.js";
import { hasPostDeployHooks, printWireRecovery } from "../utils/post-deploy-hooks.js";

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
    .addOption(
      new Option(
        "--only <contract>",
        "Run only the hooks that call this contract or reference its ${contracts.<name>.…} placeholders"
      ).conflicts("from")
    )
    .option("-y, --yes", "Automatically confirm mainnet transactions without interactive prompt")
    .action(
      (options: {
        network?: string;
        source: string;
        from?: string;
        only?: string;
        yes?: boolean;
      }) =>
        runCliAction(async () => {
          const config = await loadConfig();
          const network = resolveNetwork(config, options.network);
          const { name: networkName, config: networkConfig } = network;

          logger.info(`Network: ${formatNetworkOrigin(network)}`);

          // Validate the selector before any prompt. With no hooks configured it fails too (plain
          // `ctg wire` stays a no-op).
          if (options.from !== undefined) {
            assertPostDeployFrom(config, options.from);
          }

          if (options.only !== undefined && !config.contracts[options.only]) {
            throw new CaatingaError(
              `--only "${options.only}" is not a contract in caatinga.config.ts.`,
              CaatingaErrorCode.CONTRACT_NOT_FOUND,
              `Configured contracts: ${Object.keys(config.contracts).join(", ")}.`
            );
          }

          if (!hasPostDeployHooks(config)) {
            logger.info("No postDeploy or postDeployRead hooks configured in caatinga.config.ts.");
            return;
          }

          if (
            options.only !== undefined &&
            listPostDeployHooksFor(config, options.only).length === 0
          ) {
            logger.info(`No postDeploy or postDeployRead hook references "${options.only}".`);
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
              only: options.only,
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
              if (options.only === undefined) {
                printWireRecovery(error, config, networkName, options.source);
              } else {
                // `--from` would also run hooks outside the filter, so the resume advice is to
                // repeat the filtered run once the cause is fixed.
                logger.info(
                  `After fixing the cause, run the same command again (--only ${options.only}). Hooks before it in this run were already applied; check that repeating them is safe.`
                );
              }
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
