import { Command } from "commander";
import {
  collectProjectStatus,
  formatNetworkOrigin,
  frontendBindingsConfigHint,
  loadConfig,
  resolveNetwork,
  type ContractStatusEntry,
} from "@caatinga/core";
import { collectZkStatus, type ZkCircuitStatus } from "@caatinga/zk";
import { npxCli } from "../utils/cli-name.js";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { renderTable } from "../utils/table.js";

function shortId(value: string | undefined): string {
  if (!value) return "—";
  return value.length > 12 ? `${value.slice(0, 5)}…${value.slice(-4)}` : value;
}

function shortHash(value: string | undefined): string {
  if (!value) return "—";
  return value.slice(0, 8);
}

function toRow(entry: ContractStatusEntry): string[] {
  return [
    entry.name,
    shortId(entry.contractId),
    shortHash(entry.wasmHash),
    entry.deployed ? "✓" : "✗",
    entry.bindings.frontendUnconfigured ? "skipped" : entry.bindings.status,
    entry.dependencies.length > 0 ? entry.dependencies.join(", ") : "—",
  ];
}

const ZK_DRIFT_LABEL: Record<ZkCircuitStatus["status"], string> = {
  "not-built": "not built",
  "up-to-date": "up to date",
  "circuit-changed": "circuit changed",
  "input-changed": "inputs changed",
  "vk-changed": "verification key changed",
  "artifacts-missing": "artifacts missing",
};

function reportZkDrift(statuses: ZkCircuitStatus[]): void {
  logger.info("");
  logger.info("ZK circuits:");
  for (const entry of statuses) {
    logger.info(`  ${entry.name}: ${ZK_DRIFT_LABEL[entry.status]}`);
    if (entry.ceremonyType) {
      logger.info(`    ceremony: ${describeCeremony(entry)}`);
    }
    for (const advisory of entry.advisories) {
      logger.info(`    ${advisory}`);
    }
  }
}

export function registerStatusCommand(program: Command): void {
  program
    .command("status")
    .description("Show deployed contracts and binding freshness per network")
    .option("-n, --network <network>", "Configured network name")
    .option("--json", "Print machine-readable JSON instead of the table")
    .option(
      "--strict",
      "Exit with code 1 when any deployed contract has bindings that are not fresh (stale, missing, or unknown); skipped without a frontend config"
    )
    .action((options: { network?: string; json?: boolean; strict?: boolean }) =>
      runCliAction(async () => {
        const config = await loadConfig();
        const requestedNetwork = options.network
          ? resolveNetwork(config, options.network)
          : undefined;
        // Without --network, status reports every network recorded in the
        // artifacts, so there is no single origin to report (#244). Only
        // label the origin when the request came from the --network flag.
        const status = await collectProjectStatus({
          config,
          networkName: options.network,
        });

        const zkStatuses = await collectZkStatus({ config });

        if (options.json) {
          // Additive: contracts and networks keep their existing shape, so
          // existing `--json` consumers and CI scripts are unaffected.
          console.log(JSON.stringify({ ...status, zk: zkStatuses }, null, 2));
        } else {
          logger.success(`Project: ${status.project}`);

          for (const network of status.networks) {
            logger.info("");
            // Origin is only known when the network came from the --network flag;
            // without it status reports every network recorded in the artifacts.
            logger.info(
              `Network: ${formatNetworkOrigin({
                name: network.network,
                origin: requestedNetwork?.origin,
              })}`
            );

            const lines = renderTable(
              ["CONTRACT", "CONTRACT ID", "WASM HASH", "DEPLOYED", "BINDINGS", "DEPS"],
              network.contracts.map(toRow)
            );
            for (const line of lines) {
              logger.info(line);
            }

            // `frontend` is optional: without it there are no bindings to check, so
            // say so once (with the config hint, since `generate` cannot run without
            // frontend.bindingsOutput) instead of warning for every contract.
            if (
              network.contracts.some(
                (entry) => entry.deployed && entry.bindings.frontendUnconfigured
              )
            ) {
              logger.info("Bindings skipped (no frontend configured).");
              for (const hintLine of frontendBindingsConfigHint().split("\n")) {
                logger.info(hintLine ? `  ${hintLine}` : "");
              }
            }

            const needsAttention = network.contracts.filter(
              (entry) =>
                entry.deployed &&
                entry.bindings.status !== "fresh" &&
                !entry.bindings.frontendUnconfigured
            );
            for (const entry of needsAttention) {
              const summary =
                `Bindings ${entry.bindings.status} for ${entry.name}` +
                `${entry.bindings.reason ? ` (${entry.bindings.reason})` : ""}`;

              logger.warn(
                `${summary} — run: ${npxCli(`generate ${entry.name} --network ${network.network}`)}`
              );
            }
          }

          // ZK drift is reported but never fed into `--strict`: the strict flag
          // guards binding freshness, and widening its meaning would silently
          // change CI outcomes for existing pipelines.
          if (zkStatuses.length > 0) {
            reportZkDrift(zkStatuses);
          }
        }

        if (options.strict) {
          const stale = status.networks.some((network) =>
            network.contracts.some(
              (entry) =>
                entry.deployed &&
                entry.bindings.status !== "fresh" &&
                !entry.bindings.frontendUnconfigured
            )
          );
          if (stale) {
            process.exitCode = 1;
          }
        }
      })
    );
}

/**
 * Caatinga can say a ceremony was imported and that its artifacts verified
 * against each other — never that it was audited, which only its participants'
 * transcript can show.
 */
function describeCeremony(entry: ZkCircuitStatus): string {
  if (entry.ceremonyType !== "mpc-multi-party") {
    return "dev single-party";
  }
  return entry.ceremonyVerifiedAt
    ? `MPC (imported, verified ${entry.ceremonyVerifiedAt.slice(0, 10)})`
    : "MPC (imported, not verified — run `ctg zk verify-ceremony`)";
}
