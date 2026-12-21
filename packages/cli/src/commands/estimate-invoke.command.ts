import { Command } from "commander";
import { estimateInvokeCost, formatNetworkOrigin, loadConfig, resolveNetwork } from "@caatinga/core";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

export function registerEstimateInvokeCommand(estimate: Command): void {
  estimate
    .command("invoke")
    .description("Estimate invoke fees without signing or submitting (advisory)")
    .argument("<target>", "Invoke target in contract.method format")
    .argument("[args...]", "Arguments forwarded to Stellar CLI after the method name")
    .option("-n, --network <network>", "Configured network name")
    .requiredOption("-s, --source <source>", "Stellar CLI identity alias used to build the invoke transaction")
    .option("--no-resolve-aliases", "Pass string args literally; skip CLI identity alias resolution")
    .action((target: string, args: string[], options: {
      network?: string;
      source: string;
      resolveAliases?: boolean;
    }) =>
      runCliAction(async () => {
        const config = await loadConfig();
        const network = resolveNetwork(config, options.network);
        logger.info(`Network: ${formatNetworkOrigin(network)}`);

        const result = await estimateInvokeCost({
          config,
          target,
          args,
          networkName: options.network,
          source: options.source,
          resolveAliases: options.resolveAliases,
        });

        logger.info(`Invoke estimate: ${result.contractName}.${result.method}`);
        if (!result.simulation.ok) {
          logger.warn(`Fee estimate unavailable: ${result.simulation.error}`);
        } else {
          logger.info(`Inclusion fee: ${result.inclusionFeeStroops} stroops`);
          logger.info(`Resource fee: ${result.resourceFeeStroops} stroops`);
          logger.info(`Total (estimate): ${result.totalFeeStroops} stroops`);
        }
        logger.warn(`Rent estimate unavailable: ${result.rentEstimate.reason}`);
        logger.warn("Advisory estimate only — actual fees may differ under network congestion or contract complexity.");
      })
    );
}
