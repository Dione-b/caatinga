import { readArtifacts } from "../artifacts/read-artifacts.js";
import type { CaatingaConfig, PostDeployHook } from "../config/config.schema.js";
import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";
import { resolveNetwork } from "../networks/resolve-network.js";
import { isMainnetNetwork } from "../networks/mainnet-guardrails.js";
import { checkBinary } from "../shell/check-binary.js";
import { isTransientCaatingaFailure } from "../shell/is-transient-command-failure.js";
import { runCommand } from "../shell/run-command.js";
import { buildStellarNetworkArgs } from "../stellar-cli/build-stellar-network-args.js";
import { parseSubmittedTransaction } from "../stellar-cli/parse-submitted-transaction.js";
import { formatNamedCliArgs } from "./format-cli-args.js";
import { readContract } from "./read-contract.js";
import { resolveDeployArgs } from "./resolve-deploy-args.js";
import { resolveMethodArgs, stripLegacyDoubleEscape } from "./resolve-method-args.js";
import { assertSafeSourceAccount } from "./source-account.js";
import { assertExpect } from "./verify-expect.js";
import { resolvePlaceholders } from "./placeholder-engine.js";
import { resolveSourceAddress } from "./resolve-source-address.js";
import { assertSorobanSymbol } from "../soroban/assert-soroban-symbol.js";
import { TRANSACTION_TIMEOUT_MS } from "../shell/command-timeouts.js";
import { withRetries } from "../retry.js";

export type RunPostDeployHooksOptions = {
  config: CaatingaConfig;
  networkName?: string;
  source?: string;
  cwd?: string;
  onTransientHookRetry?: (info: {
    hook: PostDeployHookResult;
    attempt: number;
    maxAttempts: number;
    delayMs: number;
  }) => void;
  /** Override retry backoff delays (primarily for tests). */
  hookRetryDelaysMs?: readonly number[];
  /**
   * Resume point: skip every hook before this one. Accepts `contract.method` (first match) or the
   * hook's 1-based position in run order (postDeploy first, then postDeployRead).
   */
  from?: string;
  /**
   * Run only the hooks that touch this contract: hooks that call it, and hooks whose args or
   * `expect` reference `${contracts.<name>.…}`. Cannot be combined with `from`.
   */
  only?: string;
};

/** A configured hook with its 1-based position in run order. */
export type PostDeployHookRef = {
  contract: string;
  method: string;
  kind: "invoke" | "read";
  position: number;
};

export type FailedPostDeployHook = {
  contract: string;
  method: string;
  /** 1-based position in run order. */
  position: number;
  /** The invoke returned successfully before verification failed. */
  invokeCompleted: boolean;
  /** Hooks this run applied before the failure (hooks skipped with `from` are not counted). */
  appliedInRun: number;
  /**
   * Set when the invoke failed after Stellar CLI signed this transaction (for example a timeout
   * after submission), so it may have been applied on-chain. Check it before running the hook again.
   */
  unconfirmedTransactionHash?: string;
};

export type PostDeployHookResult = {
  contract: string;
  method: string;
  result?: string;
  kind: "invoke" | "read";
};

const DEFAULT_HOOK_RETRY_DELAYS_MS = [2000, 5000] as const;

function isTransientHookFailure(error: unknown): boolean {
  return isTransientCaatingaFailure(error, CaatingaErrorCode.INVOKE_FAILED);
}

// The network rejects these before applying the transaction, so a signed one did not land.
const REJECTED_BEFORE_APPLY_PATTERN = /tx_?bad_?seq|bad sequence|bad seq/i;

/** Stellar CLI's stderr from a failed command, when the error carries it. */
function failedCommandStderr(error: unknown): string {
  const cause = error instanceof CaatingaError ? error.cause : error;
  return typeof cause === "object" &&
    cause !== null &&
    "stderr" in cause &&
    typeof cause.stderr === "string"
    ? cause.stderr
    : "";
}

/**
 * Hash of a transaction Stellar CLI signed before the command failed, when the failure does not
 * prove it was rejected. Such a transaction may have been applied, so it must not run again blindly.
 */
function unconfirmedTransactionHash(error: unknown): string | undefined {
  const stderr = failedCommandStderr(error);
  const hash = parseSubmittedTransaction(stderr)?.hash;
  if (!hash) {
    return undefined;
  }

  const text =
    error instanceof CaatingaError ? `${error.message}\n${error.hint ?? ""}\n${stderr}` : stderr;
  return REJECTED_BEFORE_APPLY_PATTERN.test(text) ? undefined : hash;
}

const failedHooks = new WeakMap<object, FailedPostDeployHook>();

/**
 * The hook a failed `runPostDeployHooks` call stopped at, for a `ctg wire --from` hint. Follows
 * `cause` links, so an error that wraps the original still reports it.
 */
export function getFailedPostDeployHook(error: unknown): FailedPostDeployHook | undefined {
  let current = error;
  for (let depth = 0; depth < 10 && typeof current === "object" && current !== null; depth += 1) {
    const failed = failedHooks.get(current);
    if (failed) {
      return failed;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

function hookLabel(hook: PostDeployHook): string {
  return `${hook.contract}.${hook.method}`;
}

function resolveFromIndex(hooks: PostDeployHook[], from: string): number {
  const trimmed = from.trim();
  let index = -1;
  if (/^\d+$/.test(trimmed)) {
    const position = Number(trimmed);
    if (position >= 1 && position <= hooks.length) {
      index = position - 1;
    }
  } else {
    index = hooks.findIndex((hook) => hookLabel(hook) === trimmed);
  }

  if (index === -1) {
    const valid = hooks.map((hook, i) => `  ${i + 1}. ${hookLabel(hook)}`).join("\n");
    throw new CaatingaError(
      `--from "${from}" does not match any post-deploy hook.`,
      CaatingaErrorCode.WIRE_FROM_NOT_FOUND,
      hooks.length === 0
        ? "No postDeploy or postDeployRead hooks are configured in caatinga.config.ts."
        : `Use contract.method or a position:\n${valid}`
    );
  }

  return index;
}

/**
 * Throws `CAATINGA_WIRE_FROM_NOT_FOUND` when `from` matches no configured hook. Lets callers
 * reject a bad `--from` before asking for confirmation or touching the network.
 */
export function assertPostDeployFrom(config: CaatingaConfig, from: string): void {
  resolveFromIndex(collectHooks(config), from);
}

function hookReferencesContract(hook: PostDeployHook, contractName: string): boolean {
  if (hook.contract === contractName) {
    return true;
  }
  const placeholder = `\${contracts.${contractName}.`;
  const expectValue = typeof hook.expect === "object" ? hook.expect.value : hook.expect;
  return [...Object.values(hook.args ?? {}), expectValue].some(
    (value) => typeof value === "string" && value.includes(placeholder)
  );
}

function assertOnlyContract(config: CaatingaConfig, only: string): void {
  if (!config.contracts[only]) {
    throw new CaatingaError(
      `--only "${only}" is not a contract in caatinga.config.ts.`,
      CaatingaErrorCode.CONTRACT_NOT_FOUND,
      `Configured contracts: ${Object.keys(config.contracts).join(", ")}.`
    );
  }
}

/**
 * The hooks `ctg wire --only <contractName>` runs: those that call the contract or reference
 * `${contracts.<contractName>.…}` in their args or `expect`, with their positions in run order.
 */
export function listPostDeployHooksFor(
  config: CaatingaConfig,
  contractName: string
): PostDeployHookRef[] {
  return collectHooks(config).flatMap((hook, index) =>
    hookReferencesContract(hook, contractName)
      ? [
          {
            contract: hook.contract,
            method: hook.method,
            kind: hook.kind,
            position: index + 1,
          },
        ]
      : []
  );
}

function collectHooks(config: CaatingaConfig): PostDeployHook[] {
  const hooks: PostDeployHook[] = [];

  for (const hook of config.postDeploy ?? []) {
    hooks.push({ ...hook, kind: hook.kind ?? "invoke" });
  }

  for (const hook of config.postDeployRead ?? []) {
    hooks.push({ ...hook, kind: "read" });
  }

  return hooks;
}

async function resolveHookExpect(
  hook: PostDeployHook,
  options: {
    artifacts: Awaited<ReturnType<typeof readArtifacts>>;
    network: string;
    hookSource: string;
    cwd: string;
  }
): Promise<import("../config/config.schema.js").ExpectSpec | undefined> {
  if (hook.expect === undefined) {
    return undefined;
  }

  const isStringPlaceholder = typeof hook.expect === "string" && hook.expect.includes("${");
  const isObjectPlaceholder =
    typeof hook.expect === "object" &&
    typeof hook.expect.value === "string" &&
    hook.expect.value.includes("${");

  if (!isStringPlaceholder && !isObjectPlaceholder) {
    return hook.expect;
  }

  const sourceAddress = await resolveSourceAddress({
    source: options.hookSource,
    cwd: options.cwd,
  });

  const context = {
    artifacts: options.artifacts,
    network: options.network,
    sourceAddress,
  };

  if (isStringPlaceholder) {
    return resolvePlaceholders(hook.expect as string, context);
  }

  const expectObj = hook.expect as Exclude<typeof hook.expect, string | undefined>;
  return {
    ...expectObj,
    value: resolvePlaceholders(expectObj.value as string, context),
  };
}

export async function runPostDeployHooks(
  options: RunPostDeployHooksOptions
): Promise<PostDeployHookResult[]> {
  const cwd = options.cwd ?? process.cwd();
  const hooks = collectHooks(options.config);

  if (options.only !== undefined) {
    if (options.from !== undefined) {
      throw new CaatingaError(
        "Wiring accepts either a resume point (from) or a contract filter (only), not both.",
        CaatingaErrorCode.INVALID_CONFIG,
        "Run ctg wire with --only <contract> or with --from <hook>."
      );
    }
    assertOnlyContract(options.config, options.only);
  }

  if (hooks.length === 0) {
    // A selector with nothing to select is an error, not a silent no-op.
    if (options.from !== undefined) {
      resolveFromIndex(hooks, options.from);
    }
    return [];
  }

  const network = resolveNetwork(options.config, options.networkName);
  const source = assertSafeSourceAccount(options.source);
  const artifacts = await readArtifacts(cwd);
  const results: PostDeployHookResult[] = [];
  const startIndex = options.from === undefined ? 0 : resolveFromIndex(hooks, options.from);
  const only = options.only;
  const selected = hooks
    .map((_, index) => index)
    .filter((index) =>
      only === undefined ? index >= startIndex : hookReferencesContract(hooks[index], only)
    );

  if (selected.length === 0) {
    return [];
  }

  await checkBinary("stellar", "Install Stellar CLI before running ctg wire.");

  for (const [applied, index] of selected.entries()) {
    const hook = hooks[index];
    let invokeCompleted = false;
    try {
      const result = await runHook(hook);
      invokeCompleted = result.kind === "invoke";
      const expected = await resolveHookExpect(hook, {
        artifacts,
        network: network.name,
        hookSource: hook.source || source,
        cwd,
      });
      if (expected !== undefined) {
        assertExpect(result.result ?? "", expected, `"${hook.contract}.${hook.method}"`);
      }
      results.push(result);
    } catch (error) {
      if (typeof error === "object" && error !== null) {
        const unconfirmedHash =
          hook.kind === "read" || invokeCompleted ? undefined : unconfirmedTransactionHash(error);
        failedHooks.set(error, {
          contract: hook.contract,
          method: hook.method,
          position: index + 1,
          invokeCompleted,
          appliedInRun: applied,
          ...(unconfirmedHash && { unconfirmedTransactionHash: unconfirmedHash }),
        });
      }
      throw error;
    }
  }

  return results;

  async function runHook(hook: PostDeployHook): Promise<PostDeployHookResult> {
    assertSorobanSymbol(hook.method, "postDeploy method");

    if (!options.config.contracts[hook.contract]) {
      throw new CaatingaError(
        `Post-deploy hook references unknown contract "${hook.contract}".`,
        CaatingaErrorCode.INVALID_CONFIG,
        "Fix postDeploy entries in caatinga.config.ts."
      );
    }

    const contractArtifact = artifacts.networks[network.name]?.contracts[hook.contract];
    if (!contractArtifact?.contractId) {
      throw new CaatingaError(
        `No deployed artifact found for "${hook.contract}" on "${network.name}".`,
        CaatingaErrorCode.ARTIFACT_NOT_FOUND,
        "Run ctg deploy before ctg wire."
      );
    }

    const hookSource = hook.source ? assertSafeSourceAccount(hook.source) : source;
    const hookKind = hook.kind ?? "invoke";

    const resolvedArgs = await resolveDeployArgs({
      deployArgs: hook.args,
      artifacts,
      network: network.name,
      source: hookSource,
      cwd,
    });

    for (const value of Object.values(resolvedArgs)) {
      if (typeof value === "string" && value.includes("${")) {
        throw new CaatingaError(
          `Post-deploy args for "${hook.contract}.${hook.method}" still contain unresolved placeholders.`,
          CaatingaErrorCode.DEPLOY_ARG_PLACEHOLDER_UNRESOLVED,
          "Deploy all dependencies first or fix postDeploy args in caatinga.config.ts."
        );
      }
    }

    const methodArgs = await resolveMethodArgs({
      args: resolvedArgs,
      source: hookSource,
      cwd,
    });
    const namedArgs = formatNamedCliArgs(methodArgs);
    let output = "";

    if (hookKind === "read") {
      const readResult = await readContract({
        config: options.config,
        target: `${hook.contract}.${hook.method}`,
        args: formatNamedCliArgs(stripLegacyDoubleEscape(methodArgs)),
        // Already resolved above. A second pass would look up a value whose backslash escape
        // was just stripped as an identity alias (#438).
        resolveAliases: false,
        networkName: network.name,
        source: hookSource,
        cwd,
      });
      output = readResult.result?.trim() ?? "";
    } else {
      const defaultRetryDelays = isMainnetNetwork(network.name, network.config)
        ? []
        : DEFAULT_HOOK_RETRY_DELAYS_MS;
      const retryDelaysMs = options.hookRetryDelaysMs ?? defaultRetryDelays;

      async function invokeWithRetry(): Promise<{ stdout: string; stderr: string; all: string }> {
        return withRetries({
          delays: retryDelaysMs,
          // A transaction Stellar CLI already signed may have landed: retrying could apply it twice.
          isRetryable: (error) =>
            isTransientHookFailure(error) && unconfirmedTransactionHash(error) === undefined,
          onRetry: ({ attempt, maxAttempts, delayMs }) => {
            options.onTransientHookRetry?.({
              hook: {
                contract: hook.contract,
                method: hook.method,
                kind: hookKind,
              },
              attempt,
              maxAttempts,
              delayMs,
            });
          },
          fn: () =>
            runCommand(
              "stellar",
              [
                "contract",
                "invoke",
                "--id",
                contractArtifact.contractId,
                "--source-account",
                hookSource,
                ...buildStellarNetworkArgs(network),
                "--",
                hook.method,
                ...namedArgs,
              ],
              {
                cwd,
                failureCode: CaatingaErrorCode.INVOKE_FAILED,
                timeout: TRANSACTION_TIMEOUT_MS,
              }
            ),
        });
      }

      const result = await invokeWithRetry();
      output = (result.stdout || result.all || "").trim();
    }

    return {
      contract: hook.contract,
      method: hook.method,
      result: output || undefined,
      kind: hookKind,
    };
  }
}
