export type StderrWarning = {
  message: string;
  remediation?: string;
};

/**
 * Warnings already written by this process. The compatibility checks run before every
 * `stellar` subprocess and every bindings generation, so without this a single
 * `ctg smoke` with 40 reads printed the same advisory 40 times (#454).
 */
let emittedWarnings = new Set<string>();

/** @internal — exposed for tests that need to reset the once-per-process state. */
export function _resetEmittedWarnings(): void {
  emittedWarnings = new Set();
}

/**
 * Writes a `{ message, remediation? }` warning to stderr, once per process for a given
 * text. Shared by the Stellar CLI and SDK compatibility checks' `onWarning` callbacks so
 * internal callers (e.g. `runCommand`, `generateBindings`) can opt a real
 * terminal into visible warnings without forcing stderr output on every
 * consumer of `checkStellarCliVersion`/`checkStellarSdkVersion`.
 */
export function emitWarningToStderr(warning: StderrWarning): void {
  const lines = [
    `Warning: ${warning.message}`,
    warning.remediation ? `  ${warning.remediation}` : undefined,
  ].filter((line): line is string => Boolean(line));
  const text = lines.join("\n");

  if (emittedWarnings.has(text)) {
    return;
  }
  emittedWarnings.add(text);

  process.stderr.write(`${text}\n`);
}
