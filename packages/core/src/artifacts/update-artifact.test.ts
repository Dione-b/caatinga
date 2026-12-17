import { describe, expect, it } from "vitest";
import { updateArtifact, restoreArtifactFromHistory } from "./update-artifact.js";
import type { CaatingaArtifacts } from "./artifact.schema.js";

describe("updateArtifact", () => {
  it("preserves artifacts from other networks", () => {
    const artifacts: CaatingaArtifacts = {
      project: "app",
      version: 1,
      networks: {
        mainnet: {
          contracts: {
            counter: {
              contractId: "CMAIN",
              wasmHash: "main",
              deployedAt: "2026-05-11T00:00:00.000Z",
              sourcePath: "./contracts/counter",
              wasmPath: "./target/main.wasm",
              dependencies: [],
              resolvedDeployArgs: {},
            },
          },
          dependencyGraph: {},
        },
      },
    };

    const updated = updateArtifact(artifacts, "testnet", "counter", {
      contractId: "CTEST",
      wasmHash: "test",
      deployedAt: "2026-05-11T00:00:00.000Z",
      sourcePath: "./contracts/counter",
      wasmPath: "./target/test.wasm",
      dependencies: [],
      resolvedDeployArgs: {},
    });

    expect(updated.networks.mainnet.contracts.counter.contractId).toBe("CMAIN");
    expect(updated.networks.testnet.contracts.counter.contractId).toBe("CTEST");
  });

  it("appends_history_and_bumps_schema_on_supersede", () => {
    const artifacts: CaatingaArtifacts = {
      project: "app",
      version: 1,
      networks: {
        testnet: {
          contracts: {
            counter: {
              contractId: "COLD",
              wasmHash: "old",
              deployedAt: "2026-05-11T00:00:00.000Z",
              sourcePath: "./contracts/counter",
              wasmPath: "./target/counter.wasm",
              dependencies: [],
              resolvedDeployArgs: {},
            },
          },
          dependencyGraph: {},
        },
      },
    };

    const updated = updateArtifact(
      artifacts,
      "testnet",
      "counter",
      {
        contractId: "CNEW",
        wasmHash: "new",
        deployedAt: "2026-06-21T00:00:00.000Z",
        sourcePath: "./contracts/counter",
        wasmPath: "./target/counter.wasm",
        dependencies: [],
        resolvedDeployArgs: {},
      },
      { supersedeReason: "upgrade" }
    );

    expect(updated.version).toBe(2);
    expect(updated.networks.testnet.contracts.counter.contractId).toBe("CNEW");
    expect(updated.networks.testnet.contracts.counter.history).toHaveLength(1);
    expect(updated.networks.testnet.contracts.counter.history?.[0]?.contractId).toBe("COLD");
  });

  it("appends_in_place_history_with_same_contract_id", () => {
    const artifacts: CaatingaArtifacts = {
      project: "app",
      version: 2,
      networks: {
        testnet: {
          contracts: {
            sticker: {
              contractId: "CSAME",
              wasmHash: "oldhash",
              deployedAt: "2026-05-11T00:00:00.000Z",
              sourcePath: "./contracts/sticker",
              wasmPath: "./target/sticker.wasm",
              dependencies: [],
              resolvedDeployArgs: {},
              upgradeStrategy: "in-place",
            },
          },
          dependencyGraph: {},
        },
      },
    };

    const updated = updateArtifact(
      artifacts,
      "testnet",
      "sticker",
      {
        contractId: "CSAME",
        wasmHash: "newhash",
        deployedAt: "2026-06-21T00:00:00.000Z",
        sourcePath: "./contracts/sticker",
        wasmPath: "./target/sticker.wasm",
        dependencies: [],
        resolvedDeployArgs: {},
        upgradeStrategy: "in-place",
      },
      {
        supersedeReason: "upgrade",
        upgradeType: "in-place",
        upgradeStrategy: "in-place",
      }
    );

    expect(updated.networks.testnet.contracts.sticker.contractId).toBe("CSAME");
    expect(updated.networks.testnet.contracts.sticker.wasmHash).toBe("newhash");
    expect(updated.networks.testnet.contracts.sticker.history).toHaveLength(1);
    expect(updated.networks.testnet.contracts.sticker.history?.[0]).toMatchObject({
      contractId: "CSAME",
      wasmHash: "oldhash",
      reason: "upgrade",
      upgradeType: "in-place",
    });
  });

  it("throws_when_rollback_target_missing_from_history", () => {
    const artifacts: CaatingaArtifacts = {
      project: "app",
      version: 2,
      networks: {
        testnet: {
          contracts: {
            counter: {
              contractId: "CNEW",
              wasmHash: "new",
              deployedAt: "2026-06-21T00:00:00.000Z",
              sourcePath: "./contracts/counter",
              wasmPath: "./target/counter.wasm",
              dependencies: [],
              resolvedDeployArgs: {},
              history: [],
            },
          },
          dependencyGraph: {},
        },
      },
    };

    expect(() =>
      restoreArtifactFromHistory({
        artifacts,
        networkName: "testnet",
        contractName: "counter",
        contractId: "CMISSING",
      })
    ).toThrowError(
      expect.objectContaining({
        code: "CAATINGA_ROLLBACK_TARGET_NOT_FOUND",
      })
    );
  });

  it("rollback_keeps_superseded_contract_in_history", () => {
    const artifacts: CaatingaArtifacts = {
      project: "app",
      version: 2,
      networks: {
        testnet: {
          contracts: {
            counter: {
              contractId: "CNEW",
              wasmHash: "new",
              deployedAt: "2026-06-22T00:00:00.000Z",
              sourcePath: "./contracts/counter",
              wasmPath: "./target/counter.wasm",
              dependencies: [],
              resolvedDeployArgs: {},
              history: [
                {
                  contractId: "COLD",
                  wasmHash: "old",
                  deployedAt: "2026-06-21T00:00:00.000Z",
                  supersededAt: "2026-06-22T00:00:00.000Z",
                  reason: "force-redeploy",
                },
              ],
            },
          },
          dependencyGraph: {},
        },
      },
    };

    const restored = restoreArtifactFromHistory({
      artifacts,
      networkName: "testnet",
      contractName: "counter",
      contractId: "COLD",
    });

    const counter = restored.networks.testnet.contracts.counter;
    expect(counter.contractId).toBe("COLD");
    expect(counter.wasmHash).toBe("old");
    expect(counter.history).toHaveLength(2);
    expect(counter.history?.[1]).toMatchObject({
      contractId: "CNEW",
      wasmHash: "new",
      deployedAt: "2026-06-22T00:00:00.000Z",
      reason: "rollback",
    });
  });

  it("rollback_restores_the_last_wasm_of_a_contract_upgraded_in_place", () => {
    const contract = (contractId: string, wasmHash: string) => ({
      contractId,
      wasmHash,
      deployedAt: "2026-06-21T00:00:00.000Z",
      sourcePath: "./contracts/counter",
      wasmPath: "./target/counter.wasm",
      dependencies: [],
      resolvedDeployArgs: {},
    });
    let artifacts: CaatingaArtifacts = { project: "app", version: 2, networks: {} };
    artifacts = updateArtifact(artifacts, "testnet", "counter", contract("COLD", "v1"));
    artifacts = updateArtifact(artifacts, "testnet", "counter", contract("COLD", "v2"), {
      supersedeReason: "upgrade",
      upgradeType: "in-place",
    });
    artifacts = updateArtifact(artifacts, "testnet", "counter", contract("CNEW", "v3"), {
      supersedeReason: "force-redeploy",
    });

    const restored = restoreArtifactFromHistory({
      artifacts,
      networkName: "testnet",
      contractName: "counter",
      contractId: "COLD",
    });

    const counter = restored.networks.testnet.contracts.counter;
    expect(counter.contractId).toBe("COLD");
    expect(counter.wasmHash).toBe("v2");
  });
});
