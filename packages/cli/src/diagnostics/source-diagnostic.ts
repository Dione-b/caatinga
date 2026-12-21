import {
  CaatingaError,
  CaatingaErrorCode,
  resolveNetwork,
  runCommand,
  validateSourceShape,
  type CaatingaConfig,
} from "@caatinga/core";
import type { Diagnostic } from "./types.js";

const HORIZON_BY_PASSPHRASE: Record<string, string> = {
  "Test SDF Network ; September 2015": "https://horizon-testnet.stellar.org",
  "Public Global Stellar Network ; September 2015": "https://horizon.stellar.org",
};

function skipped(label: string, message?: string): Diagnostic {
  return {
    ok: true,
    label,
    ...(message ? { warnings: [{ code: "SOURCE_NETWORK_CHECK_SKIPPED", message }] } : {}),
  };
}

export async function sourceDiagnostic(
  source: string | undefined,
  config?: CaatingaConfig,
  networkName?: string
): Promise<Diagnostic | undefined> {
  if (!source) return { ok: true, label: "source identity (skipped — no --source provided)" };

  const unsafeSource = validateSourceShape(source);
  if (unsafeSource) {
    return {
      ok: false,
      label: `source identity ${source} rejected (${unsafeSource.code})`,
      fix: unsafeSource.hint,
    };
  }

  let address: string;
  try {
    const result = await runCommand("stellar", ["keys", "public-key", source]);
    address = (result.stdout || result.all).trim().split(/\\s+/).at(-1) ?? "";
    if (!address.startsWith("G")) {
      return {
        ok: false,
        label: `source identity ${source} could not be resolved`,
        fix: "Check the Stellar CLI identity alias and run stellar keys list.",
      };
    }
  } catch (error) {
    if (error instanceof CaatingaError && error.code === CaatingaErrorCode.STELLAR_CLI_NOT_FOUND) {
      return skipped("source identity (skipped — Stellar CLI unavailable)");
    }
    return {
      ok: false,
      label: `source identity ${source} not found locally`,
      fix: `Create the identity with stellar keys generate ${source} and retry.`,
    };
  }

  if (!config) return skipped(`source identity ${source} resolved; network check skipped`, "Project network configuration is unavailable.");

  let network;
  try {
    network = resolveNetwork(config, networkName);
  } catch {
    return skipped(`source identity ${source} resolved; network check skipped`, "The selected network could not be resolved.");
  }

  const horizonUrl = HORIZON_BY_PASSPHRASE[network.config.networkPassphrase];
  if (!horizonUrl) {
    return skipped(
      `source identity ${source} resolved; network check unavailable`,
      `No Horizon endpoint is known for configured network "${network.name}". The local identity was verified, but on-network funding was not checked.`
    );
  }

  try {
    const response = await fetch(`${horizonUrl}/accounts/${encodeURIComponent(address)}`, {
      signal: AbortSignal.timeout(5_000),
    });

    if (response.status === 404) {
      const testnetHint =
        network.config.networkPassphrase === "Test SDF Network ; September 2015"
          ? ` Fund it with stellar keys generate ${source} --fund --network testnet or the Testnet Friendbot.`
          : "";
      return {
        ok: false,
        label: `source identity ${source} not found on ${network.name}`,
        fix: `The local alias resolves to ${address}, but the account does not exist on ${network.name}.${testnetHint}`,
      };
    }

    if (!response.ok) throw new Error(`Horizon returned HTTP ${response.status}`);

    const account = (await response.json()) as {
      balances?: Array<{ asset_type?: string; balance?: string }>;
    };
    const nativeBalance = account.balances?.find((balance) => balance.asset_type === "native")?.balance;
    return {
      ok: true,
      label: `source identity ${source} found on ${network.name} — ${nativeBalance ?? "XLM balance unavailable"} XLM`,
    };
  } catch (error) {
    return skipped(
      `source identity ${source} resolved; network check unavailable`,
      error instanceof Error ? error.message : String(error)
    );
  }
}
