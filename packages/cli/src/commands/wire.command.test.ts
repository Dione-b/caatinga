import { Command } from "commander";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { registerWireCommand } from "./wire.command.js";

const runPostDeployHooksMock = vi.hoisted(() => vi.fn());
const loadConfigMock = vi.hoisted(() => vi.fn());
const getFailedPostDeployHookMock = vi.hoisted(() => vi.fn());
const confirmMainnetOperationMock = vi.hoisted(() => vi.fn());

vi.mock("@caatinga/core", async () => {
  const actual = await vi.importActual<typeof import("@caatinga/core")>("@caatinga/core");
  return {
    ...actual,
    loadConfig: loadConfigMock,
    runPostDeployHooks: runPostDeployHooksMock,
    getFailedPostDeployHook: getFailedPostDeployHookMock,
  };
});

vi.mock("../utils/mainnet-guardrails.js", () => ({
  confirmMainnetOperation: confirmMainnetOperationMock,
}));

const baseConfig = {
  project: "stellar-album",
  defaultNetwork: "testnet",
  contracts: { coin: { path: "./c", wasm: "./c.wasm" } },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
};

describe("wire command", () => {
  beforeEach(() => {
    runPostDeployHooksMock.mockReset();
    loadConfigMock.mockReset();
    getFailedPostDeployHookMock.mockReset();
    confirmMainnetOperationMock.mockReset();
    confirmMainnetOperationMock.mockResolvedValue(undefined);
  });

  it("runs_when_only_postDeployRead_hooks_are_configured", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      postDeployRead: [{ contract: "coin", method: "minter", args: {}, kind: "read" }],
    });
    runPostDeployHooksMock.mockResolvedValue([{ contract: "coin", method: "minter" }]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync(["node", "caatinga", "wire", "--source", "deployer"]);

      expect(runPostDeployHooksMock).toHaveBeenCalledTimes(1);
      const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(logOutput).toContain("Wire complete");
      expect(logOutput).not.toContain("No postDeploy");
    } finally {
      logSpy.mockRestore();
    }
  });

  it("skips_when_no_hooks_are_configured", async () => {
    loadConfigMock.mockResolvedValue({ ...baseConfig, postDeploy: [], postDeployRead: [] });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync(["node", "caatinga", "wire", "--source", "deployer"]);

      expect(runPostDeployHooksMock).not.toHaveBeenCalled();
      const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(logOutput).toContain("No postDeploy or postDeployRead hooks configured");
    } finally {
      logSpy.mockRestore();
    }
  });

  it("fails_when_from_is_given_and_no_hooks_are_configured", async () => {
    loadConfigMock.mockResolvedValue({ ...baseConfig, postDeploy: [], postDeployRead: [] });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.exitCode = undefined;

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync(["node", "caatinga", "wire", "--source", "deployer", "--from", "1"]);

      expect(process.exitCode).toBe(1);
      expect(runPostDeployHooksMock).not.toHaveBeenCalled();
      const output = [...logSpy.mock.calls, ...errorSpy.mock.calls]
        .map((call) => String(call[0]))
        .join("\n");
      expect(output).toContain('--from "1" does not match any post-deploy hook');
    } finally {
      process.exitCode = undefined;
      logSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("rejects_an_unknown_from_before_the_mainnet_confirmation", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      postDeploy: [{ contract: "coin", method: "initialize", args: {}, kind: "invoke" }],
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.exitCode = undefined;

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync([
        "node",
        "caatinga",
        "wire",
        "--source",
        "deployer",
        "--from",
        "coin.typo",
      ]);

      expect(process.exitCode).toBe(1);
      expect(confirmMainnetOperationMock).not.toHaveBeenCalled();
      expect(runPostDeployHooksMock).not.toHaveBeenCalled();
      const output = [...logSpy.mock.calls, ...errorSpy.mock.calls]
        .map((call) => String(call[0]))
        .join("\n");
      expect(output).toContain('--from "coin.typo" does not match any post-deploy hook');
    } finally {
      process.exitCode = undefined;
      logSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("delegates to runPostDeployHooks", async () => {
    loadConfigMock.mockResolvedValue({
      project: "stellar-album",
      defaultNetwork: "testnet",
      contracts: { coin: { path: "./c", wasm: "./c.wasm" } },
      networks: {
        testnet: {
          rpcUrl: "https://soroban-testnet.stellar.org",
          networkPassphrase: "Test SDF Network ; September 2015",
        },
      },
      postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
    });
    runPostDeployHooksMock.mockResolvedValue([{ contract: "coin", method: "set_minter" }]);

    const program = new Command();
    registerWireCommand(program);

    await program.parseAsync(["node", "caatinga", "wire", "--source", "deployer"]);

    expect(runPostDeployHooksMock).toHaveBeenCalledWith({
      config: expect.objectContaining({ project: "stellar-album" }),
      networkName: undefined,
      source: "deployer",
      onTransientHookRetry: expect.any(Function),
    });
  });

  it("logs transient retry warnings", async () => {
    loadConfigMock.mockResolvedValue({
      project: "stellar-album",
      defaultNetwork: "testnet",
      contracts: { coin: { path: "./c", wasm: "./c.wasm" } },
      networks: {
        testnet: {
          rpcUrl: "https://soroban-testnet.stellar.org",
          networkPassphrase: "Test SDF Network ; September 2015",
        },
      },
      postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
    });
    runPostDeployHooksMock.mockImplementation(async ({ onTransientHookRetry }) => {
      onTransientHookRetry({
        hook: { contract: "coin", method: "set_minter" },
        attempt: 1,
        maxAttempts: 3,
        delayMs: 5000,
      });
      return [{ contract: "coin", method: "set_minter" }];
    });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync(["node", "caatinga", "wire", "--source", "deployer"]);

      expect(runPostDeployHooksMock).toHaveBeenCalledWith({
        config: expect.objectContaining({ project: "stellar-album" }),
        networkName: undefined,
        source: "deployer",
        onTransientHookRetry: expect.any(Function),
      });

      const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(warnOutput).toContain("Post-deploy hook coin.set_minter");
      expect(warnOutput).toContain("Retrying in 5s");
    } finally {
      warnSpy.mockRestore();
      logSpy.mockRestore();
    }
  });

  it("passes --from through to runPostDeployHooks", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
    });
    runPostDeployHooksMock.mockResolvedValue([{ contract: "coin", method: "set_minter" }]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync([
        "node",
        "caatinga",
        "wire",
        "--source",
        "deployer",
        "--from",
        "coin.set_minter",
      ]);

      expect(runPostDeployHooksMock).toHaveBeenCalledWith(
        expect.objectContaining({ from: "coin.set_minter" })
      );
    } finally {
      logSpy.mockRestore();
    }
  });

  it("passes --only through to runPostDeployHooks", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
    });
    runPostDeployHooksMock.mockResolvedValue([{ contract: "coin", method: "set_minter" }]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync([
        "node",
        "caatinga",
        "wire",
        "--source",
        "deployer",
        "--only",
        "coin",
      ]);

      expect(runPostDeployHooksMock).toHaveBeenCalledWith(
        expect.objectContaining({ only: "coin", from: undefined })
      );
    } finally {
      logSpy.mockRestore();
    }
  });

  it("does nothing when no hook references the --only contract", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      contracts: { ...baseConfig.contracts, vault: { path: "./v", wasm: "./v.wasm" } },
      postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      registerWireCommand(program);

      await program.parseAsync([
        "node",
        "caatinga",
        "wire",
        "--source",
        "deployer",
        "--only",
        "vault",
      ]);

      expect(runPostDeployHooksMock).not.toHaveBeenCalled();
      expect(confirmMainnetOperationMock).not.toHaveBeenCalled();
      const output = logSpy.mock.calls.map((call) => call[0]).join("\n");
      expect(output).toContain('No postDeploy or postDeployRead hook references "vault".');
    } finally {
      logSpy.mockRestore();
    }
  });

  it("rejects --only together with --from", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
    });
    const errorSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    try {
      const program = new Command().exitOverride();
      registerWireCommand(program);
      program.commands.forEach((command) => command.exitOverride());

      await expect(
        program.parseAsync([
          "node",
          "caatinga",
          "wire",
          "--source",
          "deployer",
          "--only",
          "coin",
          "--from",
          "1",
        ])
      ).rejects.toMatchObject({ code: "commander.conflictingOption" });
      expect(runPostDeployHooksMock).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it.each([false, true])(
    "prints recovery advice for invokeCompleted=%s",
    async (invokeCompleted) => {
      loadConfigMock.mockResolvedValue({
        ...baseConfig,
        postDeploy: [
          { contract: "coin", method: "initialize", args: {}, kind: "invoke" },
          { contract: "coin", method: "set_minter", args: {}, kind: "invoke" },
        ],
      });
      const failure = new Error("Command failed: stellar contract invoke");
      runPostDeployHooksMock.mockRejectedValue(failure);
      getFailedPostDeployHookMock.mockImplementation((error: unknown) =>
        error === failure
          ? {
              contract: "coin",
              method: "set_minter",
              position: 2,
              invokeCompleted,
              appliedInRun: 1,
            }
          : undefined
      );
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      try {
        const program = new Command();
        registerWireCommand(program);

        await program.parseAsync(["node", "caatinga", "wire", "--source", "deployer"]);

        const warnOutput = warnSpy.mock.calls.map((call) => call[0]).join("\n");
        const logOutput = logSpy.mock.calls.map((call) => call[0]).join("\n");
        expect(warnOutput).toContain(
          "Wiring stopped at hook 2 (coin.set_minter); 1 hook before it applied in this run."
        );
        if (invokeCompleted) {
          expect(warnOutput).toContain("Check the on-chain state");
          expect(logOutput).not.toContain("--from 2");
          expect(logOutput).not.toContain("--from 3");
          expect(logOutput).toContain("It was the last hook");
        } else {
          expect(logOutput).toContain("wire --network testnet --source deployer --from 2");
        }
        expect(process.exitCode).toBe(1);
      } finally {
        process.exitCode = undefined;
        warnSpy.mockRestore();
        logSpy.mockRestore();
        errorSpy.mockRestore();
      }
    }
  );
});
