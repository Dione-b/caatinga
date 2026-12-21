import { readArtifacts } from "../artifacts/read-artifacts.js";
import type { CaatingaConfig } from "../config/config.schema.js";
import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";
import { resolveNetwork } from "../networks/resolve-network.js";
import { checkBinary } from "../shell/check-binary.js";
import { runCommand } from "../shell/run-command.js";
import { buildStellarNetworkArgs } from "../stellar-cli/build-stellar-network-args.js";
import { assertSafeSourceAccount } from "./source-account.js";
import { parseInvokeTarget } from "./invoke-target.js";
import { resolveCliMethodArgs } from "./resolve-method-args.js";
import { TRANSACTION_TIMEOUT_MS } from "../shell/command-timeouts.js";

type DecodedEnvelope = {
  tx?: { tx?: { fee?: number | string; ext?: { v1?: { resource_fee?: number | string } } } };
};

function parseFeeStroops(decodedJson: string): { inclusion?: number; resource?: number } {
  let decoded: DecodedEnvelope;
  try {
    decoded = JSON.parse(decodedJson) as DecodedEnvelope;
  } catch {
    return {};
  }
  const tx = decoded.tx?.tx;
  const total = tx?.fee === undefined ? NaN : Number(tx.fee);
  const resource = tx?.ext?.v1?.resource_fee === undefined ? NaN : Number(tx.ext.v1.resource_fee);
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(resource) || resource > total) {
    return {};
  }
  return { inclusion: total - resource, resource };
}

export type InvokeCostEstimate = {
  contractName: string;
  method: string;
  network: string;
  inclusionFeeStroops?: number;
  resourceFeeStroops?: number;
  totalFeeStroops?: number;
  simulation: { ok: true } | { ok: false; error: string };
  /** Soroban rent is settled from the actual ledger footprint at apply time, not exposed as a separate simulation fee. */
  rentEstimate: { available: false; reason: string };
};

export type EstimateInvokeCostOptions = {
  config: CaatingaConfig;
  target: string;
  args?: string[];
  networkName?: string;
  source: string;
  cwd?: string;
  resolveAliases?: boolean;
};

/** Build and simulate an invoke without signing or submitting it. */
export async function estimateInvokeCost(
  options: EstimateInvokeCostOptions
): Promise<InvokeCostEstimate> {
  const cwd = options.cwd ?? process.cwd();
  const network = resolveNetwork(options.config, options.networkName);
  const target = parseInvokeTarget(options.target);
  const source = assertSafeSourceAccount(options.source);
  const artifacts = await readArtifacts(cwd);
  const artifact = artifacts.networks[network.name]?.contracts[target.contractName];

  if (!artifact) {
    throw new CaatingaError(
      `No deployed artifact found for "${target.contractName}" on "${network.name}".`,
      CaatingaErrorCode.ARTIFACT_NOT_FOUND,
      "Run ctg deploy for this contract and network before estimating an invoke."
    );
  }

  await checkBinary("stellar", "Install Stellar CLI before running ctg estimate invoke.");
  const methodArgs = await resolveCliMethodArgs(options.args ?? [], {
    source,
    cwd,
    resolveAliases: options.resolveAliases,
  });

  let inclusionFeeStroops: number | undefined;
  let resourceFeeStroops: number | undefined;
  let simulation: InvokeCostEstimate["simulation"];

  try {
    const build = await runCommand(
      "stellar",
      [
        "contract", "invoke", "--id", artifact.contractId,
        "--source-account", source, "--build-only",
        ...buildStellarNetworkArgs(network), "--", target.method, ...methodArgs,
      ],
      { cwd, failureCode: CaatingaErrorCode.ESTIMATE_FAILED, timeout: TRANSACTION_TIMEOUT_MS }
    );
    const envelope = (build.stdout || build.all).trim();
    const simulated = await runCommand(
      "stellar",
      ["tx", "simulate", "--source-account", source, ...buildStellarNetworkArgs(network), envelope],
      { cwd, failureCode: CaatingaErrorCode.ESTIMATE_FAILED, timeout: TRANSACTION_TIMEOUT_MS }
    );
    const encoded = simulated.stdout.trim();
    const decoded = await runCommand(
      "stellar", ["tx", "decode", "--output", "json", encoded],
      { cwd, failureCode: CaatingaErrorCode.ESTIMATE_FAILED, timeout: TRANSACTION_TIMEOUT_MS }
    );
    const fees = parseFeeStroops(decoded.stdout.trim());
    inclusionFeeStroops = fees.inclusion;
    resourceFeeStroops = fees.resource;
    if (inclusionFeeStroops === undefined || resourceFeeStroops === undefined) {
      simulation = { ok: false, error: "Simulation output did not contain a parseable transaction fee." };
    } else {
      simulation = { ok: true };
    }
  } catch (error) {
    simulation = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  return {
    contractName: target.contractName,
    method: target.method,
    network: network.name,
    inclusionFeeStroops,
    resourceFeeStroops,
    totalFeeStroops:
      inclusionFeeStroops === undefined || resourceFeeStroops === undefined
        ? undefined
        : inclusionFeeStroops + resourceFeeStroops,
    simulation,
    rentEstimate: {
      available: false,
      reason: "Rent is determined from the transaction's ledger changes when applied; simulation does not expose a separate rent amount.",
    },
  };
}
