import { describe, expect, it } from "vitest";
import { parseSubmittedTransaction } from "./parse-submitted-transaction.js";

const HASH = "c5551fc3ca8f37dfbb5566680192d3124c811b09fb6e3e711b153f93d9a4aa4c";

describe("parseSubmittedTransaction", () => {
  it("reads the hash and explorer link Stellar CLI 23+ prints on stderr", () => {
    // Captured from `stellar contract invoke --send=yes` (Stellar CLI 30.0.1, testnet).
    const stderr = [
      "ℹ️  Simulating transaction…",
      `ℹ️  Signing transaction: ${HASH}`,
      "🌎 Sending transaction…",
      "✅ Transaction submitted successfully!",
      `🔗 https://stellar.expert/explorer/testnet/tx/${HASH}`,
    ].join("\n");

    expect(parseSubmittedTransaction(stderr)).toEqual({
      hash: HASH,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${HASH}`,
    });
  });

  it("reads the legacy 'Transaction hash is' line", () => {
    expect(parseSubmittedTransaction(`Transaction hash is ${HASH.toUpperCase()}`)).toEqual({
      hash: HASH,
    });
  });

  it("falls back to the explorer link when the signing line has another wording", () => {
    const url = `https://stellar.expert/explorer/testnet/tx/${HASH}`;
    const stderr = [`ℹ️  Signed transaction ${HASH}`, `🔗 ${url}`].join("\n");

    expect(parseSubmittedTransaction(stderr)).toEqual({ hash: HASH, explorerUrl: url });
  });

  it("returns undefined for a simulated (read-only) call", () => {
    expect(parseSubmittedTransaction("ℹ️  Simulating transaction…\n")).toBeUndefined();
    expect(parseSubmittedTransaction("")).toBeUndefined();
  });

  it("ignores a 64-hex value that is not a signed transaction", () => {
    expect(parseSubmittedTransaction(`warning: wasm hash ${HASH}`)).toBeUndefined();
  });

  it("ignores status text and links inside contract diagnostics", () => {
    const diagnostic = `Event: Signing transaction: ${"a".repeat(64)}`;
    expect(parseSubmittedTransaction(diagnostic)).toBeUndefined();
    expect(
      parseSubmittedTransaction(
        [`Signing transaction: ${HASH}`, diagnostic, `Event: https://example.org/tx/${HASH}`].join(
          "\n"
        )
      )
    ).toEqual({ hash: HASH });
  });

  it("keeps the last transaction and only its own explorer link", () => {
    const first = "a".repeat(64);
    const stderr = [
      `ℹ️  Signing transaction: ${first}`,
      `🔗 https://stellar.expert/explorer/testnet/tx/${first}`,
      `ℹ️  Signing transaction: ${HASH}`,
    ].join("\n");

    expect(parseSubmittedTransaction(stderr)).toEqual({ hash: HASH });
  });
});
