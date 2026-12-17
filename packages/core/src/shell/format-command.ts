// Characters that every POSIX shell passes through unchanged. Anything else
// (spaces, `;`, quotes, `$`, braces, ...) needs quoting to survive a paste.
const SHELL_SAFE_PATTERN = /^[A-Za-z0-9_@%+=:,./-]+$/;

/**
 * Quotes one argument for display so it can be pasted into a POSIX shell.
 * Safe arguments are returned as they are; the rest are wrapped in single
 * quotes, with embedded single quotes written as `'\''`.
 */
export function quoteShellArg(arg: string): string {
  if (SHELL_SAFE_PATTERN.test(arg)) {
    return arg;
  }

  return `'${arg.replaceAll("'", "'\\''")}'`;
}

/**
 * Renders a command line for error messages in a form the user can paste into
 * a shell and re-run. Without quoting, an argument such as the network
 * passphrase `Test SDF Network ; September 2015` is split at the spaces and the
 * `;` ends the command.
 *
 * Display only: `runCommand` passes the argument array straight to the
 * subprocess and never builds a shell string.
 */
export function formatCommandForDisplay(command: string, args: readonly string[]): string {
  return [command, ...args].map(quoteShellArg).join(" ");
}
