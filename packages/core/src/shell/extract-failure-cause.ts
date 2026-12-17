// ANSI escape sequences (colors, cursor moves) that tools such as Stellar CLI
// and cargo emit even when their output is captured.
// eslint-disable-next-line no-control-regex
const ANSI_PATTERN = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

// A line that states an error, e.g. `❌ error: client error (Connect)` from
// Stellar CLI, `error[E0425]: cannot find value` from cargo or
// `[ERROR] snarkJS: ...` from snarkjs.
const ERROR_LINE_PATTERN = /^(\W*error(\[[^\]]*\])?\s*:|\[error\])/i;

// Error lines that only say a step failed: cargo's summary and Stellar CLI's
// report of cargo's exit status. They follow the line with the real cause.
const SUMMARY_LINE_PATTERN =
  /^\W*error:\s*(could not compile|aborting due to|exit status|build failed)/i;

// Lines that never explain a failure: clap usage footers and JS stack frames.
const NOISE_LINE_PATTERN = /^(usage:|for more information, try|at\s.*:\d+:\d+\)?$)/i;

const MAX_CAUSE_LENGTH = 200;

/**
 * Picks the line of a failed command's captured output that best explains the
 * failure, so it can be shown in the error message instead of only in the
 * hint (#407).
 *
 * Prefers the last error line that is not just a summary (`could not compile`,
 * `exit status`), then the last error line, then the last meaningful line.
 * Leading symbols such as `❌` are dropped and the result is truncated.
 * Returns `undefined` when the output has nothing usable.
 */
export function extractFailureCause(output: string | undefined): string | undefined {
  if (!output) {
    return undefined;
  }

  const lines = output
    .replace(ANSI_PATTERN, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /[a-z0-9]/i.test(line) && !NOISE_LINE_PATTERN.test(line));

  if (lines.length === 0) {
    return undefined;
  }

  const errorLines = lines.filter((line) => ERROR_LINE_PATTERN.test(line));
  const errorLine =
    errorLines.filter((line) => !SUMMARY_LINE_PATTERN.test(line)).at(-1) ?? errorLines.at(-1);
  const cause = (errorLine ?? lines[lines.length - 1])
    .replace(/^\[error\]\s*/i, "")
    .replace(/^[^\p{L}\p{N}]+/u, "");

  return cause.length > MAX_CAUSE_LENGTH ? `${cause.slice(0, MAX_CAUSE_LENGTH - 1)}…` : cause;
}
