import { describe, expect, it, vi } from "vitest";
import type { CaatingaConfig, ExpectSpec } from "../config/config.schema.js";
import { createInitialArtifacts } from "../artifacts/write-artifacts.js";
import { updateArtifact } from "../artifacts/update-artifact.js";
import { readArtifacts } from "../artifacts/read-artifacts.js";
import { readContract } from "./read-contract.js";
import { runSmokeReads } from "./run-smoke.js";

vi.mock("../artifacts/read-artifacts.js");
vi.mock("./read-contract.js");

const CONTRACT_ID = `C${"5".repeat(55)}`;
const artifacts = updateArtifact(
  createInitialArtifacts("app", { networks: ["testnet"] }),
  "testnet",
  "registry",
  {
    contractId: CONTRACT_ID,
    wasmHash: "a".repeat(64),
    deployedAt: "2026-01-01T00:00:00Z",
    sourcePath: "./contracts/registry",
    wasmPath: "./rel/registry.wasm",
    dependencies: [],
    resolvedDeployArgs: {},
  }
);

const config: CaatingaConfig = {
  project: "app",
  defaultNetwork: "testnet",
  contracts: {
    registry: {
      path: "./contracts/registry",
      wasm: "./rel/registry.wasm",
      dependsOn: [],
      deployArgs: {},
    },
  },
  networks: {
    testnet: { rpcUrl: "https://rpc.example", networkPassphrase: "test network" },
  },
};

describe("runSmokeReads", () => {
  const cases: [string, ExpectSpec | undefined, string, boolean][] = [
    ["string placeholder", '"${contracts.registry.contractId}"', JSON.stringify(CONTRACT_ID), true],
    [
      "object placeholder",
      { matcher: "contains", value: "${contracts.registry.contractId}" },
      JSON.stringify(CONTRACT_ID),
      true,
    ],
    [
      "object placeholder mismatch",
      { matcher: "contains", value: "${contracts.registry.contractId}" },
      "other",
      false,
    ],
    ["literal number", { matcher: "minLength", value: 1 }, "[1]", true],
    ["default reachable", undefined, "", false],
  ];

  it.each(cases)("checks postDeployRead with %s", async (_label, expectSpec, output, passed) => {
    vi.mocked(readArtifacts).mockResolvedValue(artifacts);
    vi.mocked(readContract).mockResolvedValue({
      target: { contractName: "registry", method: "address" },
      network: { name: "testnet", config: config.networks.testnet, origin: "config" },
      result: output,
    });
    const results = await runSmokeReads({
      config: {
        ...config,
        postDeployRead: [
          { contract: "registry", method: "address", kind: "read", args: {}, expect: expectSpec },
        ],
      },
      source: "alice",
    });

    expect(results).toEqual([
      { contract: "registry", method: "address", result: output || undefined, passed },
    ]);
  });

  it("passes already-resolved args to readContract without a second alias pass", async () => {
    vi.mocked(readArtifacts).mockResolvedValue(artifacts);
    vi.mocked(readContract).mockResolvedValue({
      target: { contractName: "registry", method: "price" },
      network: { name: "testnet", config: config.networks.testnet, origin: "config" },
      result: "1",
    });

    await runSmokeReads({
      config: {
        ...config,
        smoke: { reads: [{ contract: "registry", method: "price", args: { asset: "\\XLM" } }] },
      },
      source: "alice",
    });

    expect(vi.mocked(readContract)).toHaveBeenLastCalledWith(
      expect.objectContaining({ args: ["--asset", "XLM"], resolveAliases: false })
    );
  });

  it("keeps accepting the legacy double escape in a smoke read", async () => {
    vi.mocked(readArtifacts).mockResolvedValue(artifacts);
    vi.mocked(readContract).mockResolvedValue({
      target: { contractName: "registry", method: "price" },
      network: { name: "testnet", config: config.networks.testnet, origin: "config" },
      result: "1",
    });

    await runSmokeReads({
      config: {
        ...config,
        smoke: {
          reads: [{ contract: "registry", method: "price", args: { asset: "\\\\XLM" } }],
        },
      },
      source: "alice",
    });

    expect(vi.mocked(readContract)).toHaveBeenLastCalledWith(
      expect.objectContaining({ args: ["--asset", "XLM"] })
    );
  });
});
