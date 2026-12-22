import type { CaatingaNetwork } from "./types.js";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Resolves the `allowHttp` flag handed to generated bindings and their RPC server.
 * Explicit network config wins; otherwise loopback RPC hosts allow plain HTTP so
 * local networks (`stellar network container start`, local forwarders) work.
 */
export function resolveAllowHttp(network: Pick<CaatingaNetwork, "rpcUrl" | "allowHttp">): boolean {
  if (network.allowHttp !== undefined) {
    return network.allowHttp;
  }

  try {
    return LOOPBACK_HOSTNAMES.has(new URL(network.rpcUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}
