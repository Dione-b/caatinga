import { statSync } from "node:fs";
import path from "node:path";
import { type Command } from "commander";
import {
  CaatingaError,
  CaatingaErrorCode,
  formatNetworkOrigin,
  loadConfig,
  resolveNetwork,
} from "@caatinga/core";
import {
  buildCircuit,
  DEV_CEREMONY_TYPE,
  embeddedVkSourcePath,
  MPC_CEREMONY_TYPE,
  readCeremonyManifest,
} from "@caatinga/zk";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { createZkInstallProgress } from "../utils/zk-install-progress.js";
import {
  circuitsSharingVerifierCrate,
  resolveEmbeddedVerifier,
  resolveZkCircuit,
} from "../utils/zk-circuit.js";
import { assertZkBuildNetworkAllowed } from "../utils/zk-guardrails.js";
import { getOrCreateZkCommand } from "./zk.command.js";

export function registerZkBuildCommand(program: Command): void {
  getOrCreateZkCommand(program)
    .command("build [circuitName]")
    .description("Compile a Circom circuit and run the trusted setup")
    .option("--embed-vk", "Emit a static vk.rs artifact for the verifier contract (experimental)")
    .option(
      "-n, --network <network>",
      "Network the built artifacts are meant for (defaults to defaultNetwork)"
    )
    .option(
      "--allow-dev-ceremony",
      "Allow single-party dev ceremony when the target network is mainnet (not for production)"
    )
    .action(
      async (
        circuitName: string | undefined,
        options: { embedVk?: boolean; network?: string; allowDevCeremony?: boolean }
      ) => {
        await runCliAction(async () => {
          const config = await loadConfig();
          const target = resolveZkCircuit(config, circuitName);
          const { name, circuit, artifactsDir } = target;
          const verifier = options.embedVk ? resolveEmbeddedVerifier(config, target) : undefined;

          // The guard runs against the network the artifacts will be deployed to,
          // not just defaultNetwork: a testnet default must not let dev-ceremony
          // keys be built for a later `--network mainnet` deploy without warning.
          const network = resolveNetwork(config, options.network);
          logger.info(`Network: ${formatNetworkOrigin(network)}`);

          // The circuit is resolved before this call so the guardrail can look for
          // an existing MPC ceremony manifest and, when one is present, allow a
          // mainnet target: the build reuses rather than replaces it.
          await assertZkBuildNetworkAllowed({
            networkName: network.name,
            networkConfig: network.config,
            allowDevCeremony: Boolean(options.allowDevCeremony),
            artifactsDir,
          });

          if (verifier) {
            const vkPath = embeddedVkSourcePath(undefined, verifier.path);
            const sourceDir = path.dirname(vkPath);
            if (!statSync(sourceDir, { throwIfNoEntry: false })?.isDirectory()) {
              throw new CaatingaError(
                `Source directory for verifier "${verifier.name}" does not exist: "${sourceDir}".`,
                CaatingaErrorCode.INVALID_CONFIG,
                `Set contracts.${verifier.name}.path to a verifier crate with a src directory.`
              );
            }

            logger.warn(
              `\`--embed-vk\` writes ${path.relative(process.cwd(), vkPath)} for the \`verify_proof_embedded\` entrypoint.`
            );
            const sharing = circuitsSharingVerifierCrate(config, name, verifier.path);
            if (sharing.length > 0) {
              logger.warn(
                `This verifier crate is shared with: ${sharing.join(", ")}. It holds one embedded key, so this build replaces any key embedded for them. Give each circuit its own verifier crate to embed several keys.`
              );
            }
            logger.warn(
              `The key is compiled into the contract: run \`ctg build ${verifier.name}\` and \`ctg upgrade ${verifier.name} --source <admin>\` (same contractId) before \`ctg zk invoke ${name} --embed-vk\`. A verifier deployed without an upgrade entrypoint needs one \`ctg deploy ${verifier.name} --upgrade\` (new contractId) instead.`
            );
            logger.warn(
              "Prefer the dynamic VK flow (`verify_proof`) while the circuit is still changing; embedded VK suits a frozen circuit."
            );
          }

          logger.info(`Building circuit "${name}" with curve ${circuit.curve}...`);
          await buildCircuit({
            circuitName: name,
            circuitPath: circuit.path,
            artifactsDir,
            embedVk: Boolean(options.embedVk),
            ...(verifier && { verifierPath: verifier.path }),
            progress: createZkInstallProgress(),
          });
          logger.success(`Built circuit "${name}"`);

          // Only a dev ceremony earns this warning. Claiming one after a build
          // that reused imported MPC artifacts would be actively misleading.
          const ceremony = await readCeremonyManifest(artifactsDir);
          if (ceremony?.type === DEV_CEREMONY_TYPE) {
            logger.warn(
              `Single-party development trusted setup (network: ${network.name}). Do not use on mainnet for production.`
            );
            // A dev build always runs a fresh setup, so any earlier proof was made
            // with keys that no longer exist and will fail verification.
            logger.warn(
              `New proving and verification keys were generated: re-run \`ctg zk prove ${name}\` before invoking.`
            );
          } else if (ceremony?.type === MPC_CEREMONY_TYPE) {
            logger.info("Using imported MPC ceremony artifacts — no dev ceremony was run.");
          }
        });
      }
    );
}
