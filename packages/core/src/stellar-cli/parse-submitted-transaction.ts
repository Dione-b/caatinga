/**
 * Transaction that Stellar CLI reports on stderr when it signs and submits one.
 */
type SubmittedTransaction = {
  hash: string;
  /** Explorer link exactly as Stellar CLI printed it, when it printed one. */
  explorerUrl?: string;
};

// Stellar CLI (checked on 30.0.1; the upload-wasm fixture shows the same line) logs
// "Signing transaction: <hash>" before it submits, then an
// explorer link ending in /tx/<hash>. Older releases logged
// "Transaction hash is <hash>" (also matched by recover-deploy-contract-id).
const TX_HASH_REGEX = /(?:Signing transaction:|Transaction hash is)\s+([0-9a-f]{64})\b/gi;
const EXPLORER_URL_REGEX = /https?:\/\/\S+\/tx\/([0-9a-f]{64})\b/gi;

/**
 * Returns the last transaction Stellar CLI signed, from its stderr.
 *
 * Read-only invocations are only simulated and print no hash, so this returns
 * `undefined` for them. Parse stderr only: stdout carries the contract's return
 * value, which can itself be a 64-hex `BytesN<32>`.
 */
export function parseSubmittedTransaction(stderr: string): SubmittedTransaction | undefined {
  const hash = [...stderr.matchAll(TX_HASH_REGEX)].at(-1)?.[1]?.toLowerCase();

  if (!hash) {
    return undefined;
  }

  const explorerUrl = [...stderr.matchAll(EXPLORER_URL_REGEX)].find(
    (match) => match[1]?.toLowerCase() === hash
  )?.[0];

  return explorerUrl ? { hash, explorerUrl } : { hash };
}
