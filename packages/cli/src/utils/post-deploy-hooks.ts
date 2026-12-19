import {
  getFailedPostDeployHook,
  listPostDeployHooksFor,
  type CaatingaConfig,
  type DeployContractGraphResult,
} from "@caatinga/core";
import { logger } from "./logger.js";
import { npxCli } from "./cli-name.js";

/** True when `postDeploy` or `postDeployRead` declares at least one hook for `ctg wire` to run. */
export function hasPostDeployHooks(config: CaatingaConfig): boolean {
  return countPostDeployHooks(config) > 0;
}

/** Number of hooks `ctg wire` runs, in the same order `--from` positions count them. */
function countPostDeployHooks(config: CaatingaConfig): number {
  return (config.postDeploy?.length ?? 0) + (config.postDeployRead?.length ?? 0);
}

export function printWireRecovery(
  error: unknown,
  config: CaatingaConfig,
  networkName: string,
  source: string
): void {
  const failed = getFailedPostDeployHook(error);
  const wire = (from?: number): string =>
    npxCli(
      `wire --network ${networkName} --source ${source}${from === undefined ? "" : ` --from ${from}`}`
    );
  const printContinue = (position: number): void => {
    if (position < countPostDeployHooks(config)) {
      logger.info(`If the intended change was applied, continue with: ${wire(position + 1)}`);
    } else {
      logger.info("It was the last hook; if the intended change was applied, wiring is complete.");
    }
  };

  if (failed?.invokeCompleted) {
    logger.warn(
      `Invoke for hook ${failed.position} (${failed.contract}.${failed.method}) completed before verification failed. Check the on-chain state before retrying.`
    );
    printContinue(failed.position);
    return;
  }

  if (failed?.unconfirmedTransactionHash) {
    logger.warn(
      `Hook ${failed.position} (${failed.contract}.${failed.method}) failed after Stellar CLI signed transaction ${failed.unconfirmedTransactionHash}; it may have been applied. Look it up on-chain before running the hook again.`
    );
    logger.info(`If it was not applied, run the hook again with: ${wire(failed.position)}`);
    printContinue(failed.position);
    return;
  }

  logger.info("Recover with:");
  logger.info(`  ${wire(failed?.position)}`);
}

/**
 * After a deploy that named its contracts, `postDeploy` does not run. Says which hooks touch
 * the contracts that were just deployed and how to run only those (#441).
 */
export function printSkippedHooksNotice(
  config: CaatingaConfig,
  result: Pick<DeployContractGraphResult, "deployedContracts" | "network">,
  source: string
): void {
  for (const contract of result.deployedContracts) {
    const hooks = listPostDeployHooksFor(config, contract.name);
    if (hooks.length === 0) {
      continue;
    }
    logger.info("");
    logger.warn(
      `Post-deploy hooks did not run for "${contract.name}" (they only run on a full deploy): ${hooks
        .map((hook) => `${hook.contract}.${hook.method}`)
        .join(", ")}.`
    );
    logger.warn(
      `  Run them with: ${npxCli(
        `wire --network ${result.network.name} --source ${source} --only ${contract.name}`
      )}`
    );
  }
}

/**
 * Constructor args are fixed at deploy, so contracts deployed earlier still hold the ID a
 * redeployed dependency had before. Lists them with the two ways out (#441).
 */
export function printStaleDependentsNotice(
  result: Pick<DeployContractGraphResult, "staleDependents" | "network">,
  source: string
): void {
  for (const stale of result.staleDependents) {
    logger.info("");
    logger.warn(
      `"${stale.contract}" still holds the previous "${stale.dependency}" contract ID in its deploy arg "${stale.arg}" (${stale.previousContractId}); "${stale.dependency}" is now ${stale.contractId}.`
    );
    logger.warn(
      `  If "${stale.contract}" has a setter for it, run its hook: ${npxCli(
        `wire --network ${result.network.name} --source ${source} --only ${stale.dependency}`
      )}`
    );
    logger.warn(
      `  Otherwise redeploy it: ${npxCli(
        `deploy ${stale.contract} --network ${result.network.name} --source ${source} --force`
      )}`
    );
  }
}
