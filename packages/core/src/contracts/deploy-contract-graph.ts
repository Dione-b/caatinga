import { readArtifacts } from "../artifacts/read-artifacts.js";
import type { CaatingaConfig } from "../config/config.schema.js";
import { resolveNetwork, type ResolvedNetwork } from "../networks/resolve-network.js";
import { deployContract, type DeployContractOptions } from "./deploy-contract.js";
import { resolveDeployArgs } from "./resolve-deploy-args.js";
import { resolveDeployOrder } from "./resolve-deploy-order.js";
import { toSkippedContract, type SkippedContract } from "./deploy-skip.js";
import { verifyDependencyContracts } from "./verify-dependency-contract.js";

export type { SkippedContract } from "./deploy-skip.js";

export type StaleWasmWarning = {
  contract: string;
  message: string;
};

/**
 * A contract that was not redeployed in this run and whose recorded constructor args still
 * hold the ID a redeployed contract had before (#441).
 */
export type StaleDependent = {
  /** The contract left pointing at the old ID. */
  contract: string;
  /** The `deployArgs` key that holds it. */
  arg: string;
  /** The contract that was redeployed. */
  dependency: string;
  previousContractId: string;
  contractId: string;
};

export type DeployContractGraphResult = {
  network: ResolvedNetwork;
  /** `previousContractId` is set when the deploy replaced an already recorded contract ID. */
  deployedContracts: Array<{ name: string; contractId: string; previousContractId?: string }>;
  skippedContracts: SkippedContract[];
  staleWasmWarnings: StaleWasmWarning[];
  staleDependents: StaleDependent[];
};

export async function deployContractGraph(options: {
  config: CaatingaConfig;
  contractName?: string;
  networkName?: string;
  source?: string;
  cwd?: string;
  includeDependencies: boolean;
  force: boolean;
  upgrade?: boolean;
  ifChanged?: boolean;
  checkStaleWasm?: boolean;
  verifyDeps?: boolean;
  onTransientDeployRetry?: DeployContractOptions["onTransientDeployRetry"];
}): Promise<DeployContractGraphResult> {
  const cwd = options.cwd ?? process.cwd();
  const network = resolveNetwork(options.config, options.networkName);
  const order = resolveDeployOrder({
    contracts: options.config.contracts,
    selectedContract: options.contractName,
    includeDependencies: options.includeDependencies,
  });
  const deployedContracts: DeployContractGraphResult["deployedContracts"] = [];
  const skippedContracts: SkippedContract[] = [];
  const staleWasmWarnings: StaleWasmWarning[] = [];
  const staleWarningByCrate = new Map<
    string,
    { warning: StaleWasmWarning; firstMessage: string; others: string[] }
  >();

  for (const contractName of order) {
    // Re-read per iteration on purpose: a dependency deployed earlier in this
    // loop writes its contractId, and a later contract's arg resolution
    // (`${contracts.<dep>.contractId}`) must see it — so this cannot be hoisted
    // out of the loop (#150).
    const artifacts = await readArtifacts(cwd);
    const existing = artifacts.networks[network.name]?.contracts[contractName];
    const contractConfig = options.config.contracts[contractName];

    // #150: decide the already-deployed skip up front. It only needs `existing`
    // and the flags, so doing it before dependency verification and arg
    // resolution avoids N pointless subprocess calls (resolveDeployArgs can
    // spawn `stellar keys address`) when redeploying an up-to-date graph.
    if (existing?.contractId && !options.force && !options.ifChanged) {
      skippedContracts.push(toSkippedContract(contractName, existing.contractId, network.name));
      continue;
    }

    if (options.verifyDeps && contractConfig.dependsOn.length > 0) {
      await verifyDependencyContracts({
        dependencies: contractConfig.dependsOn,
        artifacts,
        network,
        cwd,
      });
    }

    const resolvedDeployArgs = await resolveDeployArgs({
      deployArgs: contractConfig.deployArgs,
      artifacts,
      network: network.name,
      source: options.source,
      cwd,
    });

    const result = await deployContract({
      config: options.config,
      contractName,
      networkName: network.name,
      source: options.source,
      cwd,
      force: options.force,
      upgrade: options.upgrade,
      ifChanged: options.ifChanged,
      checkStaleWasm: options.checkStaleWasm,
      resolvedDeployArgs,
      dependencies: contractConfig.dependsOn,
      onTransientDeployRetry: options.onTransientDeployRetry,
    });

    if (result.staleWasmWarning) {
      // Entries that share a crate and a WASM get the same warning: report it once and name
      // the other entries, instead of one line per instance (#450).
      const crateKey = [
        contractConfig.path,
        contractConfig.wasm,
        result.staleWasmWarning.replace(`"${contractName}"`, '""'),
      ].join("\n");
      const reported = staleWarningByCrate.get(crateKey);
      if (reported) {
        reported.others.push(contractName);
        const others = reported.others.map((name) => `"${name}"`).join(", ");
        reported.warning.message = `${reported.firstMessage} Also applies to ${others} (same crate).`;
      } else {
        const warning = { contract: contractName, message: result.staleWasmWarning };
        staleWasmWarnings.push(warning);
        staleWarningByCrate.set(crateKey, {
          warning,
          firstMessage: result.staleWasmWarning,
          others: [],
        });
      }
    }

    if (result.skipped) {
      skippedContracts.push(toSkippedContract(contractName, result.contractId, network.name));
    } else {
      const previousContractId =
        existing?.contractId && existing.contractId !== result.contractId
          ? existing.contractId
          : undefined;
      deployedContracts.push({
        name: contractName,
        contractId: result.contractId,
        ...(previousContractId && { previousContractId }),
      });
    }
  }

  return {
    network,
    deployedContracts,
    skippedContracts,
    staleWasmWarnings,
    staleDependents: await findStaleDependents(cwd, network.name, deployedContracts),
  };
}

/**
 * Constructor args are fixed when a contract is created, so a contract deployed earlier keeps
 * the ID a dependency had at that time. Lists those left behind by this run's redeploys.
 */
async function findStaleDependents(
  cwd: string,
  networkName: string,
  deployedContracts: DeployContractGraphResult["deployedContracts"]
): Promise<StaleDependent[]> {
  const replaced = deployedContracts.filter((contract) => contract.previousContractId);
  if (replaced.length === 0) {
    return [];
  }

  const redeployed = new Set(deployedContracts.map((contract) => contract.name));
  const recorded = (await readArtifacts(cwd)).networks[networkName]?.contracts ?? {};
  const stale: StaleDependent[] = [];

  for (const [contract, artifact] of Object.entries(recorded)) {
    if (redeployed.has(contract)) {
      continue;
    }
    for (const [arg, value] of Object.entries(artifact.resolvedDeployArgs ?? {})) {
      for (const dependency of replaced) {
        if (typeof value === "string" && value.includes(dependency.previousContractId as string)) {
          stale.push({
            contract,
            arg,
            dependency: dependency.name,
            previousContractId: dependency.previousContractId as string,
            contractId: dependency.contractId,
          });
        }
      }
    }
  }

  return stale;
}
