import { getFailedPostDeployHook, type CaatingaConfig } from "@caatinga/core";
import { logger } from "./logger.js";
import { npxCli } from "./cli-name.js";

/** True when `postDeploy` or `postDeployRead` declares at least one hook for `ctg wire` to run. */
export function hasPostDeployHooks(config: CaatingaConfig): boolean {
  return (config.postDeploy?.length ?? 0) > 0 || (config.postDeployRead?.length ?? 0) > 0;
}

export function printWireRecovery(error: unknown, networkName: string, source: string): void {
  const failed = getFailedPostDeployHook(error);
  if (failed?.invokeCompleted) {
    logger.warn(
      `Invoke for hook ${failed.position} (${failed.contract}.${failed.method}) completed before verification failed. Check the on-chain state before retrying.`
    );
    logger.info(
      `If the intended change was applied and more hooks remain, continue with --from ${failed.position + 1}.`
    );
    return;
  }
  const from = failed ? ` --from ${failed.position}` : "";
  logger.info("Recover with:");
  logger.info(`  ${npxCli(`wire --network ${networkName} --source ${source}${from}`)}`);
}
