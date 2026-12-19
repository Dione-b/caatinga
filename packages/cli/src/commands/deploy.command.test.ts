import { beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, rm } from "node:fs/promises";
import { Command } from "commander";
import type { CaatingaConfig } from "@caatinga/core";
import { CaatingaError, CaatingaErrorCode, generateBindingsGraph } from "@caatinga/core";
import { writeDevCeremonyManifest } from "@caatinga/zk";
import { registerDeployCommand } from "./deploy.command.js";

const deployContractGraphMock = vi.hoisted(() => vi.fn());
const generateBindingsGraphMock = vi.hoisted(() => vi.fn());
const loadConfigMock = vi.hoisted(() => vi.fn());
const runPostDeployHooksMock = vi.hoisted(() => vi.fn());
const getFailedPostDeployHookMock = vi.hoisted(() => vi.fn());

vi.mock("@caatinga/core", async () => {
  const actual = await vi.importActual<typeof import("@caatinga/core")>("@caatinga/core");
  return {
    ...actual,
    deployContractGraph: deployContractGraphMock,
    generateBindingsGraph: generateBindingsGraphMock,
    loadConfig: loadConfigMock,
    runPostDeployHooks: runPostDeployHooksMock,
    getFailedPostDeployHook: getFailedPostDeployHookMock,
  };
});

const CONTRACT_ID = `C${"2".repeat(55)}`;

const config: CaatingaConfig = {
  project: "counter-app",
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
  frontend: {
    framework: "vite-react",
    bindingsOutput: "./src/contracts/generated",
  },
};

const deployResult = {
  network: { name: "testnet" },
  deployedContracts: [{ name: "counter", contractId: CONTRACT_ID }],
  skippedContracts: [],
  staleWasmWarnings: [],
  staleDependents: [],
};

const generateResult = {
  network: { name: "testnet" },
  results: [
    {
      contractName: "counter",
      network: { name: "testnet" },
      outputDir: "/tmp/counter",
      importPath: "./src/contracts/generated/counter",
      legacyStubRemoved: false,
      output: "generated",
    },
  ],
};

function createDeployProgram(): Command {
  const program = new Command();
  program.exitOverride();
  registerDeployCommand(program);
  return program;
}

describe("deploy command", () => {
  beforeEach(() => {
    deployContractGraphMock.mockReset();
    generateBindingsGraphMock.mockReset();
    loadConfigMock.mockReset();
    loadConfigMock.mockResolvedValue(config);
    deployContractGraphMock.mockResolvedValue(deployResult);
    generateBindingsGraphMock.mockResolvedValue(generateResult);
    runPostDeployHooksMock.mockResolvedValue([]);
    getFailedPostDeployHookMock.mockReset();
    process.exitCode = undefined;
  });

  it("auto-generates bindings for the deployed contracts", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      expect(generateBindingsGraph).toHaveBeenCalledWith({
        config,
        contractNames: ["counter"],
        networkName: "testnet",
      });

      const output = logSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(output).toContain("Deploy complete");
      expect(output).toContain("Bindings generated");
      expect(output).toContain("counter → ./src/contracts/generated/counter");
      expect(output).toContain("npm run dev");
    } finally {
      logSpy.mockRestore();
    }
  });

  it("names the hooks a named deploy skipped and the stale dependents it left", async () => {
    const OLD_ID = `C${"3".repeat(55)}`;
    loadConfigMock.mockResolvedValue({
      ...config,
      contracts: { ...config.contracts, vault: { ...config.contracts.counter } },
      postDeploy: [
        {
          contract: "vault",
          method: "set_counter",
          args: { counter: "${contracts.counter.contractId}" },
        },
      ],
    });
    deployContractGraphMock.mockResolvedValue({
      ...deployResult,
      deployedContracts: [{ name: "counter", contractId: CONTRACT_ID, previousContractId: OLD_ID }],
      staleDependents: [
        {
          contract: "vault",
          arg: "counter",
          dependency: "counter",
          previousContractId: OLD_ID,
          contractId: CONTRACT_ID,
        },
      ],
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync([
        "node",
        "caatinga",
        "deploy",
        "counter",
        "--source",
        "alice",
        "--force",
      ]);

      const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(runPostDeployHooksMock).not.toHaveBeenCalled();
      expect(warnOutput).toContain('Post-deploy hooks did not run for "counter"');
      expect(warnOutput).toContain("vault.set_counter");
      expect(warnOutput).toContain("wire --network testnet --source alice --only counter");
      expect(warnOutput).toContain(`"vault" still holds the previous "counter" contract ID`);
      expect(warnOutput).toContain(OLD_ID);
      expect(warnOutput).toContain("deploy vault --network testnet --source alice --force");
      expect(process.exitCode).toBeUndefined();
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("skips generation with --no-generate and prints the manual commands", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync([
        "node",
        "caatinga",
        "deploy",
        "--source",
        "alice",
        "--no-generate",
      ]);

      expect(generateBindingsGraph).not.toHaveBeenCalled();

      const output = logSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(output).toContain("Bindings generation skipped (--no-generate).");
      expect(output).toContain("npx ctg generate counter --network testnet");
    } finally {
      logSpy.mockRestore();
    }
  });

  it("warns when bindings generation added buffer to package.json", async () => {
    generateBindingsGraphMock.mockResolvedValue({
      ...generateResult,
      results: [
        {
          ...generateResult.results[0],
          bufferDependency: { packageJsonPath: "/nonexistent-app/package.json", added: true },
        },
      ],
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(warnOutput).toContain('Set "buffer" to ^6 in /nonexistent-app/package.json');
      expect(process.exitCode).toBeUndefined();
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("keeps deploy successful when bindings generation fails", async () => {
    generateBindingsGraphMock.mockRejectedValue(
      new CaatingaError(
        "stellar bindings failed",
        CaatingaErrorCode.BINDINGS_FAILED,
        "Install Stellar CLI"
      )
    );
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      expect(process.exitCode).toBeUndefined();

      const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
      const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(logOutput).toContain("Deploy complete");
      expect(warnOutput).toContain("Deploy succeeded, but bindings generation failed.");
      expect(warnOutput).toContain("CAATINGA_BINDINGS_FAILED");
      expect(logOutput).toContain("npx ctg generate --network testnet");
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("does not generate when nothing was newly deployed", async () => {
    deployContractGraphMock.mockResolvedValue({
      ...deployResult,
      deployedContracts: [],
      skippedContracts: [{ name: "counter", contractId: CONTRACT_ID }],
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      expect(generateBindingsGraph).not.toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
    }
  });

  it("logs transient post-deploy retry warnings during full deploy wiring", async () => {
    const configWithHooks: CaatingaConfig = {
      ...config,
      postDeploy: [{ contract: "counter", method: "set_minter", args: {}, kind: "invoke" }],
    };
    loadConfigMock.mockResolvedValue(configWithHooks);
    runPostDeployHooksMock.mockImplementation(async ({ onTransientHookRetry }) => {
      onTransientHookRetry({
        hook: { contract: "counter", method: "set_minter" },
        attempt: 1,
        maxAttempts: 3,
        delayMs: 2000,
      });
      return [{ contract: "counter", method: "set_minter" }];
    });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      expect(runPostDeployHooksMock).toHaveBeenCalledWith({
        config: configWithHooks,
        networkName: undefined,
        source: "alice",
        onTransientHookRetry: expect.any(Function),
      });

      const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(warnOutput).toContain(
        "Post-deploy hook counter.set_minter hit a transient post-deploy error"
      );
      expect(warnOutput).toContain("Retrying in 2s");
    } finally {
      warnSpy.mockRestore();
      logSpy.mockRestore();
    }
  });

  it.each([
    {
      invokeCompleted: false,
      position: 2,
      method: "set_minter",
      expected: "wire --network testnet --source alice --from 2",
    },
    {
      invokeCompleted: true,
      position: 1,
      method: "initialize",
      expected: "continue with: npx ctg wire --network testnet --source alice --from 2",
    },
    {
      invokeCompleted: true,
      position: 2,
      method: "set_minter",
      expected: "It was the last hook",
    },
    {
      invokeCompleted: false,
      position: 1,
      method: "initialize",
      unconfirmedTransactionHash: "c".repeat(64),
      expected:
        "If it was not applied, run the hook again with: npx ctg wire --network testnet --source alice --from 1",
    },
  ] as Array<{
    invokeCompleted: boolean;
    position: number;
    method: string;
    unconfirmedTransactionHash?: string;
    expected: string;
  }>)(
    "prints wire recovery advice when hook $position fails (invokeCompleted=$invokeCompleted)",
    async ({ invokeCompleted, position, method, unconfirmedTransactionHash, expected }) => {
      const configWithHooks: CaatingaConfig = {
        ...config,
        postDeploy: [
          { contract: "counter", method: "initialize", args: {}, kind: "invoke" },
          { contract: "counter", method: "set_minter", args: {}, kind: "invoke" },
        ],
      };
      loadConfigMock.mockResolvedValue(configWithHooks);
      const failure = new Error("Command failed: stellar contract invoke");
      runPostDeployHooksMock.mockRejectedValue(failure);
      getFailedPostDeployHookMock.mockImplementation((error: unknown) =>
        error === failure
          ? {
              contract: "counter",
              method,
              position,
              invokeCompleted,
              appliedInRun: position - 1,
              unconfirmedTransactionHash,
            }
          : undefined
      );
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      try {
        await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

        const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
        const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
        expect(warnOutput).toContain("Deploy succeeded, but post-deploy wiring failed.");
        expect(process.exitCode).toBe(1);
        expect(logOutput).toContain(expected);
        if (unconfirmedTransactionHash) {
          expect(warnOutput).toContain(`signed transaction ${unconfirmedTransactionHash}`);
          expect(logOutput).toContain(
            "continue with: npx ctg wire --network testnet --source alice --from 2"
          );
          expect(logOutput).not.toContain("Recover with:");
        } else if (invokeCompleted) {
          expect(warnOutput).toContain("Check the on-chain state");
          expect(logOutput).not.toContain("Recover with:");
          expect(logOutput).not.toContain("--from 3");
        } else {
          expect(logOutput).toContain("Recover with:");
        }
      } finally {
        warnSpy.mockRestore();
        logSpy.mockRestore();
      }
    }
  );

  it("runs_wiring_on_full_deploy_when_only_postDeployRead_is_configured", async () => {
    const configWithReadHooks: CaatingaConfig = {
      ...config,
      postDeployRead: [{ contract: "counter", method: "get", args: {}, kind: "read" }],
    };
    loadConfigMock.mockResolvedValue(configWithReadHooks);
    runPostDeployHooksMock.mockResolvedValue([{ contract: "counter", method: "get" }]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      expect(runPostDeployHooksMock).toHaveBeenCalledWith(
        expect.objectContaining({ config: configWithReadHooks, source: "alice" })
      );
      const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(logOutput).toContain("Wire complete");
    } finally {
      logSpy.mockRestore();
    }
  });

  it("skips bindings when project has no frontend configured", async () => {
    const minimalConfig: CaatingaConfig = {
      project: "minimal-app",
      defaultNetwork: "testnet",
      contracts: config.contracts,
      networks: config.networks,
    };
    loadConfigMock.mockResolvedValue(minimalConfig);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync(["node", "caatinga", "deploy", "--source", "alice"]);

      expect(generateBindingsGraph).not.toHaveBeenCalled();
      expect(process.exitCode).toBeUndefined();

      const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
      const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(logOutput).toContain("Deploy complete");
      expect(logOutput).toContain("Bindings skipped (no frontend configured).");
      expect(warnOutput).not.toContain("Deploy succeeded, but bindings generation failed.");
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("blocks mainnet deploy of zk verifier with dev-ceremony artifacts", async () => {
    const zkConfig: CaatingaConfig = {
      project: "zk-app",
      defaultNetwork: "testnet",
      contracts: {
        verifier: {
          path: "./contracts/verifier",
          wasm: "./contracts/verifier/target/wasm32v1-none/release/verifier.wasm",
          dependsOn: [],
          deployArgs: {},
        },
      },
      networks: {
        testnet: {
          rpcUrl: "https://soroban-testnet.stellar.org",
          networkPassphrase: "Test SDF Network ; September 2015",
        },
        mainnet: {
          rpcUrl: "https://mainnet.sorobanrpc.com",
          networkPassphrase: "Public Global Stellar Network ; September 2015",
        },
      },
      zk: {
        circuits: {
          main: {
            path: "./circuits",
            protocol: "groth16",
            curve: "bls12381",
            verifierContract: "verifier",
          },
        },
      },
    };

    loadConfigMock.mockResolvedValue(zkConfig);
    await mkdir(".artifacts/zk/main", { recursive: true });
    await writeDevCeremonyManifest(".artifacts/zk/main");

    // Keep the protocol pre-flight off the real network: this test is about the
    // dev-ceremony guardrail, and a live RPC round-trip would make it flaky.
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ result: { protocolVersion: 27 } }), { status: 200 })
      );

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      await createDeployProgram().parseAsync([
        "node",
        "caatinga",
        "deploy",
        "verifier",
        "--network",
        "mainnet",
        "--source",
        "alice",
        "--yes",
      ]);

      expect(process.exitCode).toBe(1);
      const output = errorSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("CAATINGA_ZK_DEV_CEREMONY_BLOCKED");
      expect(deployContractGraphMock).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      fetchSpy.mockRestore();
      // Scoped to this test's own circuit directory. Removing the whole
      // `.artifacts/zk` tree races with the other CLI test files that use it
      // while the suite runs in parallel, and surfaces as ENOTEMPTY.
      await rm(".artifacts/zk/main", { recursive: true, force: true });
    }
  });
});
