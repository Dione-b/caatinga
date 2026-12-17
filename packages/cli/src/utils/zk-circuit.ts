import path from "node:path";
import { CaatingaError, CaatingaErrorCode, type CaatingaConfig } from "@caatinga/core";
import { zkArtifactPaths, zkArtifactsDir, type ZkArtifactPaths } from "@caatinga/zk";

type ZkCircuitConfig = NonNullable<CaatingaConfig["zk"]>["circuits"][string];

type ZkCircuitTarget = {
  name: string;
  circuit: ZkCircuitConfig;
  /** Artifacts directory of the circuit, relative to the project root. */
  artifactsDir: string;
  artifacts: ZkArtifactPaths;
};

/**
 * Resolves the circuit a `ctg zk` command acts on: the named one, or the first
 * configured circuit when no name is given.
 */
export function resolveZkCircuit(config: CaatingaConfig, circuitName?: string): ZkCircuitTarget {
  const circuits = config.zk?.circuits ?? {};
  const name = circuitName ?? Object.keys(circuits)[0];
  // Also covers a circuit name given to a project that has none configured.
  if (name === undefined || Object.keys(circuits).length === 0) {
    throw new CaatingaError(
      "No ZK circuits configured in caatinga.config.ts",
      CaatingaErrorCode.INVALID_CONFIG,
      "Run `ctg zk init` to add a circuit, or add one under zk.circuits in caatinga.config.ts."
    );
  }

  const circuit = circuits[name];
  if (!circuit) {
    throw new CaatingaError(
      `Circuit "${name}" not found in caatinga.config.ts`,
      CaatingaErrorCode.INVALID_CONFIG,
      `Configured circuits: ${Object.keys(circuits).join(", ")}.`
    );
  }

  const artifactsDir = zkArtifactsDir(name);
  return { name, circuit, artifactsDir, artifacts: zkArtifactPaths(artifactsDir) };
}

export function resolveEmbeddedVerifier(config: CaatingaConfig, target: ZkCircuitTarget) {
  const name = target.circuit.verifierContract;
  if (!name || !Object.hasOwn(config.contracts, name)) {
    throw new CaatingaError(
      name
        ? `Verifier contract "${name}" for circuit "${target.name}" is not defined in contracts.`
        : `Verifier contract not configured for circuit "${target.name}".`,
      CaatingaErrorCode.INVALID_CONFIG,
      `Set zk.circuits.${target.name}.verifierContract to a contract in caatinga.config.ts.`
    );
  }

  return { name, path: config.contracts[name].path };
}

/** Other circuits whose verifier lives in the same crate, and so share its single `vk.rs`. */
export function circuitsSharingVerifierCrate(
  config: CaatingaConfig,
  circuitName: string,
  verifierPath: string
): string[] {
  const crate = path.resolve(verifierPath);
  return Object.entries(config.zk?.circuits ?? {})
    .filter(([name, { verifierContract }]) => {
      if (name === circuitName || !verifierContract) return false;
      if (!Object.hasOwn(config.contracts, verifierContract)) return false;
      return path.resolve(config.contracts[verifierContract].path) === crate;
    })
    .map(([name]) => name);
}
