import { getFailedPostDeployHook, type CaatingaConfig } from "@caatinga/core";
import { npxCli } from "./cli-name.js";

/** True when `postDeploy` or `postDeployRead` declares at least one hook for `ctg wire` to run. */
export function hasPostDeployHooks(config: CaatingaConfig): boolean {
  return (config.postDeploy?.length ?? 0) > 0 || (config.postDeployRead?.length ?? 0) > 0;
}

/**
 * The command that resumes wiring after `error`: from the hook that failed when it is known,
 * otherwise a plain `ctg wire` (the failure happened before any hook ran).
 */
export function wireRecoveryCommand(error: unknown, networkName: string, source: string): string {
  const failed = getFailedPostDeployHook(error);
  const from = failed ? ` --from ${failed.selector}` : "";
  return npxCli(`wire --network ${networkName} --source ${source}${from}`);
}
