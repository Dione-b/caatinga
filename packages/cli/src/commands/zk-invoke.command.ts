import { type Command } from "commander";
import {
  assertProtocolForZk,
  CaatingaError,
  CaatingaErrorCode,
  formatNetworkOrigin,
  loadConfig,
  resolveNetwork,
} from "@caatinga/core";
import { assertDevCeremonyAllowed, assertInvokeInputs, invokeVerifier } from "@caatinga/zk";
import { runCliAction } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { confirmMainnetOperation } from "../utils/mainnet-guardrails.js";
import { resolveZkCircuit } from "../utils/zk-circuit.js";
import { getOrCreateZkCommand } from "./zk.command.js";
import { assertEmbedVkInvokeSupported } from "../utils/zk-guardrails.js";

export function registerZkInvokeCommand(program: Command): void {
  getOrCreateZkCommand(program)
    .command("invoke [circuitName]")
    .description("Serialize the proof and invoke the verifier contract")
    .option(
      "--embed-vk",
      "Call verify_proof_embedded (needs ctg zk build --embed-vk and the rebuilt verifier on chain)"
    )
    .option("-n, --network <network>", "Configured network name (defaults to defaultNetwork)")
    .option("-y, --yes", "Automatically confirm mainnet transactions without interactive prompt")
    .option(
      "--allow-dev-ceremony",
      "Allow dev-ceremony ZK artifacts on mainnet (not for production)"
    )
    .requiredOption(
      "-s, --source <identity>",
      "Stellar CLI identity alias that can sign (for example alice)"
    )
    .action(
      async (
        circuitName: string | undefined,
        options: {
          embedVk?: boolean;
          network?: string;
          yes?: boolean;
          allowDevCeremony?: boolean;
          source: string;
        }
      ) => {
        await runCliAction(async () => {
          assertEmbedVkInvokeSupported({ embedVk: Boolean(options.embedVk) });

          const config = await loadConfig();
          const { name, circuit, artifactsDir, artifacts } = resolveZkCircuit(config, circuitName);
          if (!circuit.verifierContract) {
            throw new CaatingaError(
              `Verifier contract not configured for circuit "${name}"`,
              CaatingaErrorCode.INVALID_CONFIG,
              `Set zk.circuits.${name}.verifierContract in caatinga.config.ts to the verifier's contract name.`
            );
          }

          // Before any network call: invoking ahead of `ctg zk prove` names the missing step.
          await assertInvokeInputs({
            circuitName: name,
            proofPath: artifacts.proof,
            publicSignalsPath: artifacts.publicSignals,
            verificationKeyPath: artifacts.verificationKey,
            embedVk: Boolean(options.embedVk),
          });

          const network = resolveNetwork(config, options.network);
          const { name: networkName, config: networkConfig } = network;

          logger.info(`Network: ${formatNetworkOrigin(network)}`);

          // Runs after the ceremony gate so a blocked dev-ceremony invoke still
          // reports CAATINGA_ZK_DEV_CEREMONY_BLOCKED rather than a confirmation error.
          await assertDevCeremonyAllowed({
            networkName,
            networkConfig,
            artifactsDir,
            allowDevCeremony: Boolean(options.allowDevCeremony),
            operation: `ctg zk invoke ${name}`,
          });

          const protocolAdvisory = await assertProtocolForZk({
            networkName,
            networkConfig,
            operation: `ctg zk invoke ${name}`,
          });
          if (protocolAdvisory) {
            logger.warn(protocolAdvisory);
          }

          await confirmMainnetOperation({
            operation: "invoke",
            networkName,
            networkConfig,
            contractName: name,
            contractId: circuit.verifierContract,
            source: options.source,
            yes: options.yes,
          });

          const result = await invokeVerifier({
            verifierContract: circuit.verifierContract,
            circuitName: name,
            network: networkName,
            sourceAccount: options.source,
            proofPath: artifacts.proof,
            vkPath: artifacts.verificationKey,
            publicSignalsPath: artifacts.publicSignals,
            embedVk: Boolean(options.embedVk),
            config,
          });

          logger.success(`Proof verified for circuit "${name}"`);
          logger.info("");
          logger.info(`Verifier: ${result.verifierContract}`);
          logger.info(`Contract ID: ${result.contractId}`);
          logger.info(`Public signals: ${result.publicSignals.join(", ")}`);
        });
      }
    );
}
