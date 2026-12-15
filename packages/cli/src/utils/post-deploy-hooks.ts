import { getFailedPostDeployHook, type CaatingaConfig } from "@caatinga/core";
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
