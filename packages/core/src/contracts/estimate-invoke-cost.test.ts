import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaatingaConfig } from "../config/config.schema.js";
import { createInitialArtifacts, writeArtifacts } from "../artifacts/write-artifacts.js";

const runCommand = vi.hoisted(() => vi.fn());
vi.mock("../shell/run-command.js", () => ({ runCommand }));
vi.mock("../shell/check-binary.js", () => ({ checkBinary: vi.fn(async () => undefined) }));

import { estimateInvokeCost } from "./estimate-invoke-cost.js";

const config: CaatingaConfig = {
  project: "app",
  defaultNetwork: "testnet",
  contracts: {
    counter: {
      path: "./contracts/counter",
      wasm: "./contracts/counter/target/wasm32v1-none/release/counter.wasm",
      dependsOn: [],
      deployArgs: {},
    },
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
};

describe("estimateInvokeCost", () => {
  let cwd: string;

  beforeEach(async () => {
    runCommand.mockReset();
    cwd = await mkdtemp(path.join(os.tmpdir(), "caatinga-estimate-invoke-"));
    const artifacts = createInitialArtifacts("app", { networks: ["testnet"] });
    artifacts.networks.testnet!.contracts.counter = {
      contractId: `C${"A".repeat(55)}`,
      wasmHash: "a".repeat(64),
      deployedAt: "2026-06-21T00:00:00.000Z",
      sourcePath: "./contracts/counter",
      wasmPath: "./contracts/counter/target/wasm32v1-none/release/counter.wasm",
      dependencies: [],
      resolvedDeployArgs: {},
    };
    await writeArtifacts(artifacts, cwd);
    await writeFile(path.join(cwd, "caatinga.config.ts"), "export default {}", "utf8");
    runCommand.mockImplementation(async (_cmd: string, args: string[]) => {
      if (args.includes("--build-only")) return { stdout: "BUILT_XDR", stderr: "", all: "BUILT_XDR" };
      if (args[1] === "simulate") return { stdout: "SIMULATED_XDR", stderr: "", all: "SIMULATED_XDR" };
      if (args[1] === "decode") {
        const decoded = JSON.stringify({ tx: { tx: { fee: 65856, ext: { v1: { resource_fee: "65756" } } } } });
        return { stdout: decoded, stderr: "", all: decoded };
      }
      throw new Error("unexpected stellar command");
    });
  });

  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true });
  });

  it("builds and simulates an invoke and returns the inclusion/resource fee breakdown", async () => {
    const result = await estimateInvokeCost({
      config,
      target: "counter.increment",
      args: ["--amount", "2"],
      networkName: "testnet",
      source: "alice",
      cwd,
    });

    expect(result.simulation).toEqual({ ok: true });
    expect(result.inclusionFeeStroops).toBe(100);
    expect(result.resourceFeeStroops).toBe(65756);
    expect(result.totalFeeStroops).toBe(65856);
    expect(result.rentEstimate.available).toBe(false);
    expect(runCommand).toHaveBeenCalledWith(
      "stellar",
      expect.arrayContaining(["contract", "invoke", "--id", `C${"A".repeat(55)}`, "--build-only"]),
      expect.anything()
    );
    expect(runCommand).toHaveBeenCalledWith(
      "stellar",
      ["tx", "simulate", "--source-account", "alice", "--network", "testnet", "BUILT_XDR"],
      expect.anything()
    );
  });

  it("returns an unavailable fee result when simulation fails", async () => {
    runCommand.mockImplementation(async (_cmd: string, args: string[]) => {
      if (args.includes("--build-only")) return { stdout: "BUILT_XDR", stderr: "", all: "BUILT_XDR" };
      throw new Error("simulation rejected");
    });

    const result = await estimateInvokeCost({
      config,
      target: "counter.increment",
      networkName: "testnet",
      source: "alice",
      cwd,
    });

    expect(result.simulation).toEqual({ ok: false, error: "simulation rejected" });
    expect(result.totalFeeStroops).toBeUndefined();
  });
});
