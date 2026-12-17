import { afterEach, describe, expect, it, vi } from "vitest";
import { loadTestnetXlmBalance } from "./xlm-balance.js";

const publicKey = "GAYOLLLUIZE4DZMBB2ZBKGBUBZLIOYU6XFLW37GBP2VZD3ABNXCW4BVA";
const { signal } = new AbortController();

afterEach(() => vi.unstubAllGlobals());

describe("loadTestnetXlmBalance", () => {
  it("reads the connected account on Testnet and preserves native balance precision", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        balances: [
          { asset_type: "credit_alphanum4", asset_code: "XLM", balance: "999.0000000" },
          { asset_type: "native", balance: "123.4567890" },
        ],
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadTestnetXlmBalance(publicKey, signal)).resolves.toBe("123.4567890");
    expect(fetchMock).toHaveBeenCalledWith(
      `https://horizon-testnet.stellar.org/accounts/${publicKey}`,
      { signal }
    );
  });

  it("distinguishes an unfunded account from a Horizon failure", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadTestnetXlmBalance(publicKey, signal)).resolves.toBeNull();
    await expect(loadTestnetXlmBalance(publicKey, signal)).rejects.toThrow("HTTP 503");
  });

  it("rejects a successful response without a native balance", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ balances: [] })));

    await expect(loadTestnetXlmBalance(publicKey, signal)).rejects.toThrow(
      "missing the native balance"
    );
  });
});
