import { describe, expect, it } from "vitest";
import { contract, Networks, StrKey } from "@stellar/stellar-sdk";
import { CaatingaErrorCode } from "@caatinga/core/browser";
import {
  normalizeSimulationValue,
  prepareReadTransaction,
  readSimulationResult,
} from "./transaction-simulate.js";

describe("transaction-simulate", () => {
  it("should_unwrap_ok_results_from_stellar_bindings", () => {
    const value = {
      isOk: () => true,
      isErr: () => false,
      unwrap: () => true,
      unwrapErr: () => {
        throw new Error("not err");
      },
    };

    expect(normalizeSimulationValue<boolean>(value, "verifier", "verify_proof")).toBe(true);
  });

  it("should_throw_when_stellar_result_is_err", () => {
    const value = {
      isOk: () => false,
      isErr: () => true,
      unwrap: () => {
        throw new Error("not ok");
      },
      unwrapErr: () => ({ message: "MalformedVerifyingKey" }),
    };

    expect(() => normalizeSimulationValue(value, "verifier", "verify_proof")).toThrowError(
      expect.objectContaining({
        code: CaatingaErrorCode.XDR_RESULT_FAILED,
        message: expect.stringContaining("MalformedVerifyingKey"),
      })
    );
  });

  it("keeps the contract error number when the SDK has no variant documentation", async () => {
    const undocumentedError = { message: "" };
    const rpcUrl = "https://rpc.example";
    const transaction = await contract.AssembledTransaction.build({
      contractId: StrKey.encodeContract(Buffer.alloc(32)),
      method: "read",
      networkPassphrase: Networks.TESTNET,
      rpcUrl,
      simulate: false,
      parseResultXdr: () => 0,
      errorTypes: { 2: { message: "" }, 3: undocumentedError },
    });
    transaction.simulation = {
      id: "1",
      latestLedger: 1,
      _parsed: true,
      events: [],
      error: "HostError: Error(Contract, #3)",
    };

    expect(() => readSimulationResult(transaction, "counter", "read", rpcUrl)).toThrow(
      expect.objectContaining({
        code: CaatingaErrorCode.XDR_RESULT_FAILED,
        message: expect.stringContaining("contract error #3"),
        cause: undocumentedError,
      })
    );
  });

  it("reports an undocumented variant when a custom binding provides no error mapping", () => {
    const raw = { result: new contract.Err({ message: "" }) };

    expect(() => readSimulationResult(raw, "counter", "read", "https://rpc.example")).toThrow(
      expect.objectContaining({
        code: CaatingaErrorCode.XDR_RESULT_FAILED,
        message: 'Simulation for "counter.read" returned an undocumented contract error.',
      })
    );
  });

  it("should_read_simulation_result_from_assembled_transaction", () => {
    const raw = {
      result: {
        isOk: () => true,
        isErr: () => false,
        unwrap: () => false,
        unwrapErr: () => {
          throw new Error("not err");
        },
      },
    };

    expect(
      readSimulationResult<boolean>(raw, "verifier", "verify_proof", "https://rpc.example")
    ).toBe(false);
  });

  it("should_classify_account_not_found_during_preparation", async () => {
    await expect(
      prepareReadTransaction(
        { prepare: () => Promise.reject(new Error("ACCOUNT_NOT_FOUND")) },
        "verifier",
        "verify_proof",
        "https://rpc.example"
      )
    ).rejects.toMatchObject({
      code: CaatingaErrorCode.SIMULATION_ACCOUNT_NOT_FOUND,
      hint: expect.stringContaining("Fund this Stellar account"),
    });
  });

  it("should_classify_resource_limit_during_preparation", async () => {
    await expect(
      prepareReadTransaction(
        { prepare: () => Promise.reject(new Error("HostError: Error(Budget, ExceededLimit)")) },
        "verifier",
        "verify_proof",
        "https://rpc.example"
      )
    ).rejects.toMatchObject({ code: CaatingaErrorCode.SIMULATION_RESOURCE_LIMIT });
  });

  it("should_classify_archived_entry_with_restore_preamble", async () => {
    await expect(
      prepareReadTransaction(
        {
          prepare: () =>
            Promise.reject({
              error: "Simulation requires restoration",
              restorePreamble: { minResourceFee: "100" },
            }),
        },
        "verifier",
        "verify_proof",
        "https://rpc.example"
      )
    ).rejects.toMatchObject({
      code: CaatingaErrorCode.SIMULATION_ENTRY_ARCHIVED,
      hint: expect.stringContaining("restore: true"),
      cause: expect.objectContaining({
        restorePreamble: expect.objectContaining({ minResourceFee: "100" }),
      }),
    });
  });

  it("should_classify_simulation_errors_thrown_by_the_result_getter", () => {
    const raw = {
      get result(): unknown {
        throw new Error('Transaction simulation failed: "HostError: Error(Budget, ExceededLimit)"');
      },
    };

    expect(() =>
      readSimulationResult(raw, "verifier", "verify_proof", "https://rpc.example")
    ).toThrow(expect.objectContaining({ code: CaatingaErrorCode.SIMULATION_RESOURCE_LIMIT }));
  });

  it("should_wrap_unknown_result_getter_errors_as_XDR_PREPARE_FAILED", () => {
    const raw = {
      get result(): unknown {
        throw new Error("socket hang up");
      },
    };

    expect(() =>
      readSimulationResult(raw, "verifier", "verify_proof", "https://rpc.example")
    ).toThrow(expect.objectContaining({ code: CaatingaErrorCode.XDR_PREPARE_FAILED }));
  });
});
