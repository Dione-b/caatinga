import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaatingaConfig } from "../config/config.schema.js";
import { createInitialArtifacts, writeArtifacts } from "../artifacts/write-artifacts.js";
import { updateArtifact } from "../artifacts/update-artifact.js";
import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";

const runCommand = vi.hoisted(() => vi.fn());

vi.mock("../shell/run-command.js", () => ({
  runCommand,
}));

import {
  assertPostDeployFrom,
  getFailedPostDeployHook,
  listPostDeployHooksFor,
  runPostDeployHooks,
} from "./run-post-deploy.js";

const CONTRACT_ID = `C${"5".repeat(55)}`;

const config: CaatingaConfig = {
  project: "app",
  defaultNetwork: "testnet",
  contracts: {
    coin: {
      path: "./contracts/coin",
      wasm: "./rel/coin.wasm",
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
  postDeploy: [{ contract: "coin", method: "set_minter", args: {}, kind: "invoke" }],
};

function invokeCalls() {
  return runCommand.mock.calls.filter(
    ([command, args]) => command === "stellar" && args[0] === "contract" && args[1] === "invoke"
  );
}

describe("runPostDeployHooks", () => {
  let tmpDir: string;

  beforeEach(async () => {
    runCommand.mockReset();
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        return { stdout: "", stderr: "", all: "" };
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-wire-"));
    await mkdir(path.join(tmpDir, "rel"), { recursive: true });

    const artifacts = updateArtifact(
      createInitialArtifacts("app", { networks: ["testnet"] }),
      "testnet",
      "coin",
      {
        contractId: CONTRACT_ID,
        wasmHash: "a".repeat(64),
        deployedAt: new Date().toISOString(),
        sourcePath: "./contracts/coin",
        wasmPath: "./rel/coin.wasm",
        dependencies: [],
        resolvedDeployArgs: {},
      }
    );
    await writeArtifacts(artifacts, tmpDir);
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("should_retry_hook_when_stellar_reports_bad_sequence", async () => {
    let attempts = 0;
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        attempts += 1;
        if (attempts === 1) {
          throw new CaatingaError(
            "Command failed: stellar contract invoke",
            CaatingaErrorCode.INVOKE_FAILED,
            "transaction failed: TxBadSeq"
          );
        }
        return { stdout: "ok", stderr: "", all: "ok" };
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    const retries: Array<{ attempt: number; maxAttempts: number; delayMs: number }> = [];

    const result = await runPostDeployHooks({
      config,
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
      onTransientHookRetry: ({ attempt, maxAttempts, delayMs }) => {
        retries.push({ attempt, maxAttempts, delayMs });
      },
    });

    expect(result).toEqual([
      { contract: "coin", method: "set_minter", result: "ok", kind: "invoke" },
    ]);
    expect(invokeCalls()).toHaveLength(2);
    expect(retries).toEqual([{ attempt: 1, maxAttempts: 2, delayMs: 0 }]);
  });

  describe("transactions Stellar CLI signed before failing", () => {
    const SIGNED_HASH = "c5551fc3ca8f37dfbb5566680192d3124c811b09fb6e3e711b153f93d9a4aa4c";

    function failAfterSigning(hint: string) {
      return new CaatingaError(
        "Command failed: stellar contract invoke",
        CaatingaErrorCode.INVOKE_FAILED,
        hint,
        {
          stderr: [
            "ℹ️  Simulating transaction…",
            `ℹ️  Signing transaction: ${SIGNED_HASH}`,
            "🌎 Sending transaction…",
          ].join("\n"),
        }
      );
    }

    it("does_not_retry_a_signed_transaction_that_timed_out_and_reports_its_hash", async () => {
      runCommand.mockImplementation(async (command: string, args: string[]) => {
        if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
          throw failAfterSigning("error: transaction submission timeout");
        }
        return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
      });

      const error = await runPostDeployHooks({
        config,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0, 0],
      }).catch((caught: unknown) => caught);

      expect(error).toMatchObject({ code: CaatingaErrorCode.INVOKE_FAILED });
      expect(invokeCalls()).toHaveLength(1);
      expect(getFailedPostDeployHook(error)).toMatchObject({
        position: 1,
        invokeCompleted: false,
        unconfirmedTransactionHash: SIGNED_HASH,
      });
    });

    it("still_retries_a_signed_transaction_rejected_with_bad_sequence", async () => {
      let attempts = 0;
      runCommand.mockImplementation(async (command: string, args: string[]) => {
        if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
          attempts += 1;
          if (attempts === 1) {
            throw failAfterSigning("transaction failed: TxBadSeq");
          }
          return { stdout: "ok", stderr: "", all: "ok" };
        }
        return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
      });

      await expect(
        runPostDeployHooks({ config, source: "alice", cwd: tmpDir, hookRetryDelaysMs: [0] })
      ).resolves.toHaveLength(1);
      expect(invokeCalls()).toHaveLength(2);
    });

    it("leaves_the_hash_out_when_nothing_was_signed", async () => {
      runCommand.mockImplementation(async (command: string, args: string[]) => {
        if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
          throw new CaatingaError(
            "Command failed: stellar contract invoke",
            CaatingaErrorCode.INVOKE_FAILED,
            "simulation failed: contract trap",
            { stderr: "ℹ️  Simulating transaction…" }
          );
        }
        return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
      });

      const error = await runPostDeployHooks({ config, source: "alice", cwd: tmpDir }).catch(
        (caught: unknown) => caught
      );

      expect(getFailedPostDeployHook(error)).not.toHaveProperty("unconfirmedTransactionHash");
    });
  });

  it("finds_the_failed_hook_through_a_wrapping_error", async () => {
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        throw new CaatingaError(
          "Command failed: stellar contract invoke",
          CaatingaErrorCode.INVOKE_FAILED,
          "simulation failed: contract trap"
        );
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    const error = await runPostDeployHooks({ config, source: "alice", cwd: tmpDir }).catch(
      (caught: unknown) => caught
    );
    const wrapped = new CaatingaError(
      "Wiring failed",
      CaatingaErrorCode.UNEXPECTED_ERROR,
      undefined,
      new Error("intermediate", { cause: error })
    );

    expect(getFailedPostDeployHook(wrapped)).toMatchObject({ position: 1, method: "set_minter" });
    expect(getFailedPostDeployHook(new Error("unrelated"))).toBeUndefined();
  });

  it("should_use_hook_source_override_when_provided", async () => {
    const configWithSourceOverride: CaatingaConfig = {
      ...config,
      postDeploy: [
        { contract: "coin", method: "set_minter", args: {}, source: "issuer", kind: "invoke" },
      ],
    };

    const result = await runPostDeployHooks({
      config: configWithSourceOverride,
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
    });

    expect(result).toEqual([
      { contract: "coin", method: "set_minter", result: undefined, kind: "invoke" },
    ]);

    const calls = invokeCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][1]).toContain("--source-account");
    expect(calls[0][1]).toContain("issuer");
  });

  it("should_fallback_to_cli_source_when_hook_source_is_omitted", async () => {
    const result = await runPostDeployHooks({
      config,
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
    });

    expect(result).toEqual([
      { contract: "coin", method: "set_minter", result: undefined, kind: "invoke" },
    ]);

    const calls = invokeCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][1]).toContain("--source-account");
    expect(calls[0][1]).toContain("alice");
  });

  it("should_throw_when_hook_source_is_a_secret_key", async () => {
    const configWithBadSource: CaatingaConfig = {
      ...config,
      postDeploy: [
        {
          contract: "coin",
          method: "set_minter",
          args: {},
          source: "SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          kind: "invoke",
        },
      ],
    };

    await expect(
      runPostDeployHooks({
        config: configWithBadSource,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      })
    ).rejects.toMatchObject({ code: CaatingaErrorCode.SOURCE_IS_SECRET_KEY });
  });

  it("should_not_retry_hook_when_failure_is_not_transient", async () => {
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        throw new CaatingaError(
          "Command failed: stellar contract invoke",
          CaatingaErrorCode.INVOKE_FAILED,
          "simulation failed: contract trap"
        );
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    await expect(
      runPostDeployHooks({
        config,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      })
    ).rejects.toMatchObject({ code: CaatingaErrorCode.INVOKE_FAILED });

    expect(invokeCalls()).toHaveLength(1);
  });

  it.each(["invoke", "read"] as const)(
    "should_resolve_an_escaped_arg_once_for_a_%s_hook",
    async (kind) => {
      runCommand.mockImplementation(async (command: string, args: string[]) => {
        if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
          return { stdout: "1", stderr: "", all: "1" };
        }
        if (command === "stellar" && args[0] === "keys") {
          throw new Error("unexpected identity alias lookup");
        }
        return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
      });

      const hook = { contract: "coin", method: "price", args: { asset: "\\native" }, kind };
      await runPostDeployHooks({
        config:
          kind === "read"
            ? { ...config, postDeploy: [], postDeployRead: [hook] }
            : { ...config, postDeploy: [hook] },
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      });

      const [, stellarArgs] = invokeCalls()[0];
      expect(stellarArgs.slice(stellarArgs.indexOf("--") + 1)).toEqual([
        "price",
        "--asset",
        "native",
      ]);
      expect(runCommand.mock.calls.some(([, args]) => args[0] === "keys")).toBe(false);
    }
  );

  it("should_keep_accepting_the_legacy_double_escape_in_a_read_hook", async () => {
    await runPostDeployHooks({
      config: {
        ...config,
        postDeploy: [],
        postDeployRead: [
          { contract: "coin", method: "price", args: { asset: "\\\\native" }, kind: "read" },
        ],
      },
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
    });

    const [, stellarArgs] = invokeCalls()[0];
    expect(stellarArgs.slice(stellarArgs.indexOf("--") + 1)).toEqual([
      "price",
      "--asset",
      "native",
    ]);
  });

  it("should_pass_when_expect_matches_invoke_output", async () => {
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        return { stdout: "CADMINADDRESS123", stderr: "", all: "CADMINADDRESS123" };
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    const configWithExpect: CaatingaConfig = {
      ...config,
      postDeploy: [
        {
          contract: "coin",
          method: "get_admin",
          args: {},
          expect: "CADMINADDRESS123",
          kind: "invoke",
        },
      ],
    };

    const result = await runPostDeployHooks({
      config: configWithExpect,
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
    });

    expect(result).toEqual([
      { contract: "coin", method: "get_admin", result: "CADMINADDRESS123", kind: "invoke" },
    ]);
  });

  it("should_throw_when_expect_does_not_match_invoke_output", async () => {
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        return { stdout: "COTHERADDRESS", stderr: "", all: "COTHERADDRESS" };
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    const configWithExpect: CaatingaConfig = {
      ...config,
      postDeploy: [
        {
          contract: "coin",
          method: "get_admin",
          args: {},
          expect: "CADMINADDRESS123",
          kind: "invoke",
        },
      ],
    };

    await expect(
      runPostDeployHooks({
        config: configWithExpect,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      })
    ).rejects.toMatchObject({ code: CaatingaErrorCode.POST_DEPLOY_VERIFY_FAILED });
  });

  it("should_resolve_source_address_placeholder_in_expect", async () => {
    const ALICE_ADDRESS = "G" + "A".repeat(20) + "L".repeat(18) + "I".repeat(17);

    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "keys" && args[1] === "address") {
        return { stdout: ALICE_ADDRESS, stderr: "", all: ALICE_ADDRESS };
      }
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        return { stdout: ALICE_ADDRESS, stderr: "", all: ALICE_ADDRESS };
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    const configWithExpect: CaatingaConfig = {
      ...config,
      postDeploy: [
        {
          contract: "coin",
          method: "get_admin",
          args: {},
          expect: "${source.address}",
          kind: "invoke",
        },
      ],
    };

    const result = await runPostDeployHooks({
      config: configWithExpect,
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
    });

    expect(result).toEqual([
      { contract: "coin", method: "get_admin", result: ALICE_ADDRESS, kind: "invoke" },
    ]);
  });

  it("should_pass_structural_isArray_expect_when_state_is_not_empty", async () => {
    runCommand.mockImplementation(async (command: string, args: string[]) => {
      if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
        return { stdout: '[{"id":1}]', stderr: "", all: '[{"id":1}]' };
      }
      return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
    });

    const configWithExpect: CaatingaConfig = {
      ...config,
      postDeploy: [
        {
          contract: "coin",
          method: "list_items",
          args: {},
          expect: { matcher: "isArray" },
          kind: "invoke",
        },
      ],
    };

    const result = await runPostDeployHooks({
      config: configWithExpect,
      source: "alice",
      cwd: tmpDir,
      hookRetryDelaysMs: [0],
    });

    expect(result).toEqual([
      { contract: "coin", method: "list_items", result: '[{"id":1}]', kind: "invoke" },
    ]);
  });

  it("should_reject_flag_shaped_hook_method", async () => {
    const configWithBadMethod: CaatingaConfig = {
      ...config,
      postDeploy: [{ contract: "coin", method: "--help", args: {}, kind: "invoke" }],
    };

    await expect(
      runPostDeployHooks({
        config: configWithBadMethod,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      })
    ).rejects.toMatchObject({ code: CaatingaErrorCode.INVOKE_FAILED });
  });

  describe("filter with only", () => {
    const vault = {
      path: "./contracts/vault",
      wasm: "./rel/vault.wasm",
      dependsOn: [],
      deployArgs: {},
    };
    // `vault` has no artifact in this fixture, so a hook that calls it fails if it runs.
    const mixedHooks: CaatingaConfig = {
      ...config,
      contracts: { ...config.contracts, vault },
      postDeploy: [
        { contract: "coin", method: "initialize", args: {}, kind: "invoke" },
        { contract: "vault", method: "set_fee", args: {}, kind: "invoke" },
        {
          contract: "vault",
          method: "set_token",
          args: { token: "${contracts.coin.contractId}" },
          kind: "invoke",
        },
      ],
      postDeployRead: [
        {
          contract: "vault",
          method: "token",
          args: {},
          expect: "${contracts.coin.contractId}",
          kind: "read",
        },
        { contract: "coin", method: "admin", args: {}, kind: "read" },
      ],
    };

    it("lists_hooks_that_call_the_contract_or_reference_its_placeholders", () => {
      expect(listPostDeployHooksFor(mixedHooks, "coin")).toEqual([
        { contract: "coin", method: "initialize", kind: "invoke", position: 1 },
        { contract: "vault", method: "set_token", kind: "invoke", position: 3 },
        { contract: "vault", method: "token", kind: "read", position: 4 },
        { contract: "coin", method: "admin", kind: "read", position: 5 },
      ]);
      expect(listPostDeployHooksFor(mixedHooks, "vault").map((hook) => hook.position)).toEqual([
        2, 3, 4,
      ]);
    });

    it("runs_only_the_hooks_that_touch_the_contract", async () => {
      const onlyCoinCalls: CaatingaConfig = {
        ...mixedHooks,
        postDeploy: mixedHooks.postDeploy?.slice(0, 2),
        postDeployRead: mixedHooks.postDeployRead?.slice(1),
      };

      const result = await runPostDeployHooks({
        config: onlyCoinCalls,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
        only: "coin",
      });

      expect(result.map((hook) => `${hook.contract}.${hook.method}`)).toEqual([
        "coin.initialize",
        "coin.admin",
      ]);
    });

    it("runs_nothing_when_no_hook_touches_the_contract", async () => {
      const result = await runPostDeployHooks({
        config: { ...config, contracts: { ...config.contracts, vault } },
        source: "alice",
        cwd: tmpDir,
        only: "vault",
      });

      expect(result).toEqual([]);
      expect(invokeCalls()).toHaveLength(0);
    });

    it("rejects_an_unknown_contract_and_a_combination_with_from", async () => {
      await expect(
        runPostDeployHooks({ config, source: "alice", cwd: tmpDir, only: "ghost" })
      ).rejects.toMatchObject({ code: CaatingaErrorCode.CONTRACT_NOT_FOUND });
      await expect(
        runPostDeployHooks({ config, source: "alice", cwd: tmpDir, only: "coin", from: "1" })
      ).rejects.toMatchObject({ code: CaatingaErrorCode.INVALID_CONFIG });
      expect(invokeCalls()).toHaveLength(0);
    });

    it("reports_the_original_position_of_a_failed_hook", async () => {
      const failure = runPostDeployHooks({
        config: { ...mixedHooks, postDeployRead: [] },
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
        only: "vault",
      });

      await expect(failure).rejects.toMatchObject({ code: CaatingaErrorCode.ARTIFACT_NOT_FOUND });
      expect(getFailedPostDeployHook(await failure.catch((error: unknown) => error))).toMatchObject(
        { contract: "vault", method: "set_fee", position: 2, appliedInRun: 0 }
      );
    });
  });

  describe("resume with from", () => {
    const threeHooks: CaatingaConfig = {
      ...config,
      postDeploy: [
        { contract: "coin", method: "initialize", args: {}, kind: "invoke" },
        { contract: "coin", method: "set_minter", args: {}, kind: "invoke" },
        { contract: "coin", method: "set_admin", args: {}, kind: "invoke" },
      ],
    };

    function invokedMethods(): string[] {
      return invokeCalls().map(([, args]) => args[args.indexOf("--") + 1]);
    }

    it("should_skip_hooks_before_from_and_run_from_it_on", async () => {
      const result = await runPostDeployHooks({
        config: threeHooks,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
        from: "coin.set_minter",
      });

      expect(invokedMethods()).toEqual(["set_minter", "set_admin"]);
      expect(result.map((hook) => hook.method)).toEqual(["set_minter", "set_admin"]);
    });

    it("assertPostDeployFrom_validates_without_running_hooks", () => {
      expect(() => assertPostDeployFrom(threeHooks, "coin.set_minter")).not.toThrow();
      expect(() => assertPostDeployFrom(threeHooks, "3")).not.toThrow();
      expect(() => assertPostDeployFrom(threeHooks, "4")).toThrow(
        expect.objectContaining({ code: CaatingaErrorCode.WIRE_FROM_NOT_FOUND })
      );
      expect(() =>
        assertPostDeployFrom({ ...config, postDeploy: [], postDeployRead: [] }, "1")
      ).toThrow(expect.objectContaining({ code: CaatingaErrorCode.WIRE_FROM_NOT_FOUND }));
      expect(invokeCalls()).toHaveLength(0);
    });

    it("should_accept_a_1_based_position_as_from", async () => {
      await runPostDeployHooks({
        config: threeHooks,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
        from: "3",
      });

      expect(invokedMethods()).toEqual(["set_admin"]);
    });

    it("should_reject_from_that_matches_no_hook_and_list_valid_ones", async () => {
      const failure = runPostDeployHooks({
        config: threeHooks,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
        from: "coin.mint",
      });

      await expect(failure).rejects.toMatchObject({
        code: CaatingaErrorCode.WIRE_FROM_NOT_FOUND,
        hint: expect.stringContaining("2. coin.set_minter"),
      });
      await expect(
        runPostDeployHooks({
          config: threeHooks,
          source: "alice",
          cwd: tmpDir,
          hookRetryDelaysMs: [0],
          from: "4",
        })
      ).rejects.toMatchObject({ code: CaatingaErrorCode.WIRE_FROM_NOT_FOUND });
      expect(invokeCalls()).toHaveLength(0);
    });

    it("should_reject_from_when_no_hooks_are_configured", async () => {
      const noHooks: CaatingaConfig = { ...config, postDeploy: [], postDeployRead: [] };
      await expect(
        runPostDeployHooks({
          config: noHooks,
          source: "alice",
          cwd: tmpDir,
          hookRetryDelaysMs: [0],
          from: "1",
        })
      ).rejects.toMatchObject({
        code: CaatingaErrorCode.WIRE_FROM_NOT_FOUND,
        hint: expect.stringContaining("No postDeploy or postDeployRead hooks"),
      });
      await expect(
        runPostDeployHooks({
          config: noHooks,
          source: "alice",
          cwd: tmpDir,
          hookRetryDelaysMs: [0],
        })
      ).resolves.toEqual([]);
      expect(invokeCalls()).toHaveLength(0);
    });

    it("should_report_the_failed_hook_so_wire_can_resume_from_it", async () => {
      runCommand.mockImplementation(async (command: string, args: string[]) => {
        if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
          if (args.includes("set_minter")) {
            throw new CaatingaError(
              "Command failed: stellar contract invoke",
              CaatingaErrorCode.INVOKE_FAILED,
              "simulation failed: contract trap"
            );
          }
          return { stdout: "", stderr: "", all: "" };
        }
        return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
      });

      const error = await runPostDeployHooks({
        config: threeHooks,
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      }).catch((caught: unknown) => caught);

      expect(error).toMatchObject({ code: CaatingaErrorCode.INVOKE_FAILED });
      expect(getFailedPostDeployHook(error)).toEqual({
        contract: "coin",
        method: "set_minter",
        position: 2,
        invokeCompleted: false,
        appliedInRun: 1,
      });
      expect(invokedMethods()).toEqual(["initialize", "set_minter"]);
    });

    it("marks a completed invoke when verification fails", async () => {
      const hook = { ...threeHooks.postDeploy![0], expect: "unexpected-result" };
      const error = await runPostDeployHooks({
        config: { ...threeHooks, postDeploy: [hook] },
        source: "alice",
        cwd: tmpDir,
      }).catch((caught: unknown) => caught);
      expect(error).toMatchObject({ code: CaatingaErrorCode.POST_DEPLOY_VERIFY_FAILED });
      expect(getFailedPostDeployHook(error)).toMatchObject({ position: 1, invokeCompleted: true });
    });

    it("should_report_the_correct_position_when_contract_method_repeats", async () => {
      runCommand.mockImplementation(async (command: string, args: string[]) => {
        if (command === "stellar" && args[0] === "contract" && args[1] === "invoke") {
          if (invokeCalls().length === 2) {
            throw new CaatingaError(
              "Command failed: stellar contract invoke",
              CaatingaErrorCode.INVOKE_FAILED,
              "simulation failed: contract trap"
            );
          }
          return { stdout: "", stderr: "", all: "" };
        }
        return { stdout: "stellar 23.0.0", stderr: "", all: "stellar 23.0.0" };
      });

      const error = await runPostDeployHooks({
        config: {
          ...config,
          postDeploy: [
            { contract: "coin", method: "set_minter", args: {}, kind: "invoke" },
            { contract: "coin", method: "set_minter", args: {}, kind: "invoke" },
          ],
        },
        source: "alice",
        cwd: tmpDir,
        hookRetryDelaysMs: [0],
      }).catch((caught: unknown) => caught);

      expect(getFailedPostDeployHook(error)).toMatchObject({ position: 2, invokeCompleted: false });
    });
  });
});
