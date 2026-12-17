import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { registerZkBuildCommand } from "./zk-build.command.js";

const buildCircuitMock = vi.hoisted(() => vi.fn());
const readCeremonyManifestMock = vi.hoisted(() => vi.fn());
const loadConfigMock = vi.hoisted(() => vi.fn());

vi.mock("@caatinga/zk", async () => {
  const actual = await vi.importActual<typeof import("@caatinga/zk")>("@caatinga/zk");
  return {
    ...actual,
    buildCircuit: buildCircuitMock,
    readCeremonyManifest: readCeremonyManifestMock,
  };
});

vi.mock("@caatinga/core", async () => {
  const actual = await vi.importActual<typeof import("@caatinga/core")>("@caatinga/core");
  return {
    ...actual,
    loadConfig: loadConfigMock,
  };
});

const baseConfig = {
  project: "zk-app",
  defaultNetwork: "testnet",
  contracts: {
    verifier: {
      path: "./contracts/verifier",
      wasm: "./target/verifier.wasm",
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
  frontend: {
    framework: "vite-react" as const,
    bindingsOutput: "./src/bindings",
  },
  zk: {
    circuits: {
      main: {
        path: "circuits",
        protocol: "groth16" as const,
        curve: "bls12381" as const,
        verifierContract: "verifier",
      },
    },
  },
};

describe("zk build command", () => {
  beforeEach(() => {
    buildCircuitMock.mockReset();
    buildCircuitMock.mockResolvedValue(undefined);
    readCeremonyManifestMock.mockReset();
    // Default to a dev ceremony, matching what a fresh `ctg zk build` leaves.
    readCeremonyManifestMock.mockResolvedValue({ type: "dev-single-party", generatedAt: "now" });
    loadConfigMock.mockReset();
    loadConfigMock.mockResolvedValue(baseConfig);
  });

  it("delegates to buildCircuit with the configured circuit", async () => {
    const program = new Command();
    program.exitOverride();
    registerZkBuildCommand(program);

    await program.parseAsync(["node", "caatinga", "zk", "build", "main"]);

    expect(buildCircuitMock).toHaveBeenCalledWith({
      circuitName: "main",
      circuitPath: "circuits",
      artifactsDir: ".artifacts/zk/main",
      embedVk: false,
      progress: expect.objectContaining({
        onStatus: expect.any(Function),
        onDownloadProgress: expect.any(Function),
        onDownloadComplete: expect.any(Function),
      }),
    });
  });

  it("fails on mainnet defaultNetwork without --allow-dev-ceremony", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      defaultNetwork: "mainnet",
    });
    process.exitCode = undefined;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const program = new Command();
      program.exitOverride();
      registerZkBuildCommand(program);

      await program.parseAsync(["node", "caatinga", "zk", "build", "main"]);

      expect(process.exitCode).toBe(1);
      const output = errorSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("CAATINGA_ZK_DEV_CEREMONY_BLOCKED");
      expect(buildCircuitMock).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("fails with --network mainnet even when defaultNetwork is testnet", async () => {
    process.exitCode = undefined;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const program = new Command();
      program.exitOverride();
      registerZkBuildCommand(program);

      await program.parseAsync(["node", "caatinga", "zk", "build", "main", "--network", "mainnet"]);

      expect(process.exitCode).toBe(1);
      const output = errorSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("CAATINGA_ZK_DEV_CEREMONY_BLOCKED");
      expect(buildCircuitMock).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("allows --network testnet when defaultNetwork is mainnet", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      defaultNetwork: "mainnet",
    });

    const program = new Command();
    program.exitOverride();
    registerZkBuildCommand(program);

    await program.parseAsync(["node", "caatinga", "zk", "build", "main", "--network", "testnet"]);

    expect(buildCircuitMock).toHaveBeenCalled();
  });

  it("fails with CAATINGA_NETWORK_NOT_FOUND for an unknown --network", async () => {
    process.exitCode = undefined;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const program = new Command();
      program.exitOverride();
      registerZkBuildCommand(program);

      await program.parseAsync([
        "node",
        "caatinga",
        "zk",
        "build",
        "main",
        "--network",
        "futurenet",
      ]);

      expect(process.exitCode).toBe(1);
      const output = errorSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("CAATINGA_NETWORK_NOT_FOUND");
      expect(buildCircuitMock).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("allows mainnet defaultNetwork with --allow-dev-ceremony", async () => {
    loadConfigMock.mockResolvedValue({
      ...baseConfig,
      defaultNetwork: "mainnet",
    });

    const program = new Command();
    program.exitOverride();
    registerZkBuildCommand(program);

    await program.parseAsync(["node", "caatinga", "zk", "build", "main", "--allow-dev-ceremony"]);

    expect(buildCircuitMock).toHaveBeenCalled();
  });

  it("allows --network mainnet with --allow-dev-ceremony", async () => {
    const program = new Command();
    program.exitOverride();
    registerZkBuildCommand(program);

    await program.parseAsync([
      "node",
      "caatinga",
      "zk",
      "build",
      "main",
      "--network",
      "mainnet",
      "--allow-dev-ceremony",
    ]);

    expect(buildCircuitMock).toHaveBeenCalled();
  });

  it("falls back to defaultNetwork when --network is omitted", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      program.exitOverride();
      registerZkBuildCommand(program);

      await program.parseAsync(["node", "caatinga", "zk", "build", "main"]);

      const output = logSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("Network: testnet (config)");
      expect(buildCircuitMock).toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
    }
  });

  it("uses each circuit's configured verifier crate with --embed-vk", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "caatinga-embed-vk-build-"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const first = path.join(root, "contracts", "first");
      const second = path.join(root, "crates", "second");
      await mkdir(path.join(first, "src"), { recursive: true });
      await mkdir(path.join(second, "src"), { recursive: true });
      loadConfigMock.mockResolvedValue({
        ...baseConfig,
        contracts: {
          verifier: { ...baseConfig.contracts.verifier, path: first },
          renamed_verifier: { ...baseConfig.contracts.verifier, path: second },
        },
        zk: {
          circuits: {
            ...baseConfig.zk.circuits,
            other: { ...baseConfig.zk.circuits.main, verifierContract: "renamed_verifier" },
          },
        },
      });

      for (const circuit of ["main", "other"]) {
        const program = new Command();
        program.exitOverride();
        registerZkBuildCommand(program);
        await program.parseAsync(["node", "caatinga", "zk", "build", circuit, "--embed-vk"]);
      }

      expect(buildCircuitMock).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ embedVk: true, verifierPath: first })
      );
      expect(buildCircuitMock).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ embedVk: true, verifierPath: second })
      );
      const output = warnSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("crates/second/src/vk.rs");
      expect(output).toContain("ctg upgrade renamed_verifier");
      expect(output).not.toContain("shared with");
      expect(output).toContain("verify_proof_embedded");
    } finally {
      warnSpy.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("warns when another circuit embeds its key in the same crate", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "caatinga-embed-vk-shared-"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await mkdir(path.join(root, "src"));
      loadConfigMock.mockResolvedValue({
        ...baseConfig,
        contracts: {
          verifier: { ...baseConfig.contracts.verifier, path: root },
          alias: { ...baseConfig.contracts.verifier, path: `${root}/` },
        },
        zk: {
          circuits: {
            ...baseConfig.zk.circuits,
            other: { ...baseConfig.zk.circuits.main, verifierContract: "alias" },
            unlinked: { ...baseConfig.zk.circuits.main, verifierContract: undefined },
          },
        },
      });
      const program = new Command();
      program.exitOverride();
      registerZkBuildCommand(program);
      await program.parseAsync(["node", "caatinga", "zk", "build", "main", "--embed-vk"]);

      const output = warnSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("shared with: other.");
      expect(buildCircuitMock).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });

  it.each([
    [undefined, "Verifier contract not configured"],
    ["unknown", 'Verifier contract "unknown"'],
    ["verifier", 'Source directory for verifier "verifier"'],
  ])(
    "rejects an invalid embedded verifier before building (%s)",
    async (verifierContract, message) => {
      const root = await mkdtemp(path.join(os.tmpdir(), "caatinga-embed-vk-missing-"));
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      process.exitCode = undefined;
      try {
        loadConfigMock.mockResolvedValue({
          ...baseConfig,
          contracts: { verifier: { ...baseConfig.contracts.verifier, path: root } },
          zk: { circuits: { main: { ...baseConfig.zk.circuits.main, verifierContract } } },
        });
        const program = new Command();
        program.exitOverride();
        registerZkBuildCommand(program);
        await program.parseAsync(["node", "caatinga", "zk", "build", "main", "--embed-vk"]);

        expect(process.exitCode).toBe(1);
        const output = errorSpy.mock.calls.map((call) => String(call[0])).join("\n");
        expect(output).toContain("CAATINGA_INVALID_CONFIG");
        expect(output).toContain(message);
        expect(buildCircuitMock).not.toHaveBeenCalled();
      } finally {
        errorSpy.mockRestore();
        process.exitCode = undefined;
        await rm(root, { recursive: true, force: true });
      }
    }
  );

  it("does not claim a dev ceremony when imported MPC artifacts were reused", async () => {
    readCeremonyManifestMock.mockResolvedValue({
      type: "mpc-multi-party",
      generatedAt: "now",
      circuitHash: "a".repeat(64),
      publicSignals: 1,
    });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const program = new Command();
      program.exitOverride();
      registerZkBuildCommand(program);

      await program.parseAsync(["node", "caatinga", "zk", "build", "main"]);

      const warnings = warnSpy.mock.calls.map((call) => String(call[0])).join("\n");
      expect(warnings).not.toContain("Single-party development trusted setup");
      expect(logSpy.mock.calls.map((call) => String(call[0])).join("\n")).toContain(
        "imported MPC ceremony artifacts"
      );
    } finally {
      warnSpy.mockRestore();
      logSpy.mockRestore();
    }
  });
});
