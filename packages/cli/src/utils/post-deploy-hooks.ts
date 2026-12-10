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
  if (failed?.invokeCompleted) {
    logger.warn(
      `Invoke for hook ${failed.position} (${failed.contract}.${failed.method}) completed before verification failed. Check the on-chain state before retrying.`
    );
    if (failed.position < countPostDeployHooks(config)) {
      logger.info(
        `If the intended change was applied, continue with: ${npxCli(`wire --network ${networkName} --source ${source} --from ${failed.position + 1}`)}`
      );
    } else {
      logger.info("It was the last hook; if the intended change was applied, wiring is complete.");
    }
    return;
  }
  const from = failed ? ` --from ${failed.position}` : "";
  logger.info("Recover with:");
  logger.info(`  ${npxCli(`wire --network ${networkName} --source ${source}${from}`)}`);
}
