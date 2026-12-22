import { afterEach, describe, expect, it, vi } from "vitest";
import { CaatingaError, CaatingaErrorCode, runCommand } from "@caatinga/core";
import { sourceDiagnostic } from "./source-diagnostic.js";

vi.mock("@caatinga/core", async () => {
  const actual = await vi.importActual<typeof import("@caatinga/core")>("@caatinga/core");
  return { ...actual, runCommand: vi.fn() };
});

const config = {
  project: "app",
  defaultNetwork: "testnet",
  contracts: { counter: { path: "./counter", wasm: "./counter.wasm", dependsOn: [], deployArgs: {} } },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
};

const address = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

afterEach(() => vi.restoreAllMocks());

describe("sourceDiagnostic", () => {
  it("rejects public, secret, and seed phrase sources before invoking Stellar CLI", async () => {
    for (const [source, code] of [
      [address, "CAATINGA_SOURCE_IS_PUBLIC_KEY"],
      ["SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "CAATINGA_SOURCE_IS_SECRET_KEY"],
      ["my seed phrase", "CAATINGA_SOURCE_IS_SEED_PHRASE"],
    ]) {
      const diagnostic = await sourceDiagnostic(source);
      expect(diagnostic?.ok).toBe(false);
      expect(diagnostic?.label).toContain(code);
    }
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("checks account existence and reports the native XLM balance", async () => {
    vi.mocked(runCommand).mockResolvedValue({ stdout: address, stderr: "", all: address });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ balances: [{ asset_type: "native", balance: "12.5000000" }] }), { status: 200 })
    );

    const diagnostic = await sourceDiagnostic("alice", config as never, "testnet");

    expect(fetchSpy).toHaveBeenCalledWith(
      `https://horizon-testnet.stellar.org/accounts/${address}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(diagnostic).toEqual(expect.objectContaining({ ok: true, label: expect.stringContaining("12.5000000 XLM") }));
  });

  it("reports an account missing from the selected network", async () => {
    vi.mocked(runCommand).mockResolvedValue({ stdout: address, stderr: "", all: address });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404 }));

    const diagnostic = await sourceDiagnostic("alice", config as never, "testnet");

    expect(diagnostic).toEqual(expect.objectContaining({
      ok: false,
      label: expect.stringContaining("not found on testnet"),
      fix: expect.stringContaining("Friendbot"),
    }));
  });

  it("skips the source diagnostic when Stellar CLI is missing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    vi.mocked(runCommand).mockRejectedValue(
      new CaatingaError("Stellar CLI was not found.", CaatingaErrorCode.STELLAR_CLI_NOT_FOUND)
    );

    const diagnostic = await sourceDiagnostic("alice", config as never, "testnet");

    expect(diagnostic).toEqual(expect.objectContaining({
      ok: true,
      label: expect.stringContaining("skipped — Stellar CLI unavailable"),
    }));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
