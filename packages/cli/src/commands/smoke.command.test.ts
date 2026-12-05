import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { resolveNetwork, runSmokeReads } from "@caatinga/core";
import { registerSmokeCommand } from "./smoke.command.js";

vi.mock("@caatinga/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@caatinga/core")>()),
  loadConfig: vi.fn(async () => ({})),
  resolveNetwork: vi.fn(() => ({
    name: "testnet",
    origin: "config",
    config: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  })),
  runSmokeReads: vi.fn(async () => [{ contract: "counter", method: "get", passed: true }]),
}));

const runSmokeReadsMock = vi.mocked(runSmokeReads);
const resolveNetworkMock = vi.mocked(resolveNetwork);

/**
 * `ctg smoke` without --source announced `Using source identity "alice".` and then
 * failed with SOURCE_ACCOUNT_REQUIRED, because it passed the raw --source option
 * (undefined) to runSmokeReads instead of the identity it had just resolved. This
 * also broke `ctg ci run` without --source, which spawns `ctg smoke` without it.
 */
describe("ctg smoke source identity", () => {
  const originalEnvSource = process.env.CAATINGA_SOURCE;

  beforeEach(() => {
    runSmokeReadsMock.mockClear();
    delete process.env.CAATINGA_SOURCE;
    process.exitCode = undefined;
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    if (originalEnvSource === undefined) {
      delete process.env.CAATINGA_SOURCE;
    } else {
      process.env.CAATINGA_SOURCE = originalEnvSource;
    }
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  async function run(args: string[] = []): Promise<void> {
    const program = new Command().exitOverride();
    registerSmokeCommand(program);
    await program.parseAsync(["node", "ctg", "smoke", ...args]);
  }

  it("should_pass_the_announced_default_identity_to_smoke_reads", async () => {
    await run();

    expect(runSmokeReadsMock).toHaveBeenCalledWith(expect.objectContaining({ source: "alice" }));
    expect(process.exitCode).toBeUndefined();
  });

  it("should_pass_CAATINGA_SOURCE_when_no_flag_is_given", async () => {
    process.env.CAATINGA_SOURCE = "deployer";

    await run();

    expect(runSmokeReadsMock).toHaveBeenCalledWith(expect.objectContaining({ source: "deployer" }));
  });

  it("should_pass_an_explicit_source_unchanged", async () => {
    process.env.CAATINGA_SOURCE = "deployer";

    await run(["--source", "ci"]);

    expect(runSmokeReadsMock).toHaveBeenCalledWith(expect.objectContaining({ source: "ci" }));
  });

  it("should_still_refuse_the_alice_fallback_on_mainnet", async () => {
    resolveNetworkMock.mockReturnValueOnce({
      name: "mainnet",
      origin: "flag",
      config: {
        rpcUrl: "https://mainnet.example",
        networkPassphrase: "Public Global Stellar Network ; September 2015",
      },
    } as never);

    await run(["--network", "mainnet"]);

    expect(runSmokeReadsMock).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });
});
