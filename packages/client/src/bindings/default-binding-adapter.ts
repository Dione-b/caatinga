import { CaatingaError, CaatingaErrorCode } from "@caatinga/core/browser";
import type { CaatingaBindingAdapter } from "../types.js";

interface BindingWithClient {
  Client?: new (input: {
    contractId: string;
    /** Omitted/undefined for wallet-less reads: the SDK then uses its local null account. */
    publicKey?: string;
    rpcUrl: string;
    networkPassphrase: string;
    allowHttp?: boolean;
  }) => unknown;
  /**
   * Set by the scaffolded placeholder binding (`src/contracts/generated/.../index.ts`)
   * that ships with templates so they type-check before `ctg generate`. Real
   * Stellar CLI bindings never set this, so its presence means generate hasn't run.
   */
  __caatingaPlaceholder?: boolean;
}

export function createDefaultBindingAdapter(binding: BindingWithClient): CaatingaBindingAdapter {
  return {
    createClient({ contractId, publicKey, rpcUrl, networkPassphrase, allowHttp }) {
      if (binding.__caatingaPlaceholder) {
        throw new CaatingaError(
          "Placeholder bindings are still in use; the app cannot reach the contract.",
          CaatingaErrorCode.PLACEHOLDER_BINDING,
          "Run `ctg generate <contract> --network <network>`, then restart the dev server."
        );
      }

      if (!binding.Client) {
        throw new CaatingaError(
          "Generated binding does not export Client.",
          CaatingaErrorCode.BINDING_CLIENT_NOT_FOUND,
          "Run ctg generate <contract> --network <network> (uses @stellar/stellar-sdk generate)."
        );
      }

      return new binding.Client({
        contractId,
        publicKey,
        rpcUrl,
        networkPassphrase,
        ...(allowHttp !== undefined ? { allowHttp } : {})
      });
    },

    async callMethod({ client, method, args, methodOptions }) {
      const candidate = client as Record<string, unknown>;
      const fn = candidate[method];

      if (typeof fn !== "function") {
        throw new CaatingaError(
          `Binding method "${method}" was not found.`,
          CaatingaErrorCode.BINDING_METHOD_NOT_FOUND,
          "Check the contract method name or regenerate bindings."
        );
      }

      if (args !== undefined && methodOptions !== undefined) {
        return fn.call(client, args, methodOptions);
      }

      if (args !== undefined) {
        return fn.call(client, args);
      }

      return methodOptions !== undefined ? fn.call(client, methodOptions) : fn.call(client);
    }
  };
}
