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
const TX_HASH_REGEX =
  /^[ \t]*(?:ℹ️?[ \t]+)?(?:Signing transaction:|Transaction hash is)[ \t]+([0-9a-f]{64})[ \t]*$/gim;
const EXPLORER_URL_REGEX = /^[ \t]*(?:🔗[ \t]+)?(https?:\/\/\S+\/tx\/([0-9a-f]{64}))[ \t]*$/gim;

/**
 * Returns the last transaction Stellar CLI signed, from its stderr.
 *
 * Read-only invocations are only simulated and print no hash, so this returns
 * `undefined` for them. Parse stderr only: stdout carries the contract's return
 * value, which can itself be a 64-hex `BytesN<32>`.
 */
export function parseSubmittedTransaction(stderr: string): SubmittedTransaction | undefined {
  const explorerMatches = [...stderr.matchAll(EXPLORER_URL_REGEX)];
  // The explorer link carries the hash too: fall back to it if the signing line changes wording.
  const hash = (
    [...stderr.matchAll(TX_HASH_REGEX)].at(-1)?.[1] ?? explorerMatches.at(-1)?.[2]
  )?.toLowerCase();

  if (!hash) {
    return undefined;
  }

  const explorerUrl = explorerMatches.find((match) => match[2]?.toLowerCase() === hash)?.[1];

  return explorerUrl ? { hash, explorerUrl } : { hash };
}
